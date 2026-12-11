import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/http';
import { addDaysISO, todayISO } from '../../lib/dates';
import { makeTask } from '../../test/fakeApi';
import TaskForm from './TaskForm';

function setup(props: Partial<Parameters<typeof TaskForm>[0]> = {}) {
  const onSubmit = vi.fn(async () => {});
  const onCancel = vi.fn();
  render(<TaskForm onSubmit={onSubmit} onCancel={onCancel} {...props} />);
  return { onSubmit, onCancel, user: userEvent.setup() };
}
const submitButton = () => screen.getByRole('button', { name: /create task|save changes/i });

describe('TaskForm', () => {
  it('needs a title', async () => {
    const { onSubmit, user } = setup();
    await user.click(submitButton());
    expect(await screen.findByText('Title is required')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends what was entered, with a quick date', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText('Title'), '  Renew passport ');
    await user.selectOptions(screen.getByLabelText('Category'), 'Documents');
    await user.click(screen.getByRole('button', { name: 'Tomorrow' }));
    await user.click(screen.getByRole('radio', { name: 'High' }));
    await user.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Renew passport',
      category: 'Documents',
      priority: 'High',
      dueDate: addDaysISO(todayISO(), 1),
      repeat: 'none',
      notes: '',
    });
  });

  it('sends a repeat and notes, and says when the next one will be', async () => {
    const { onSubmit, user } = setup({ initial: makeTask({ title: 'Car insurance', dueDate: '2027-03-31' }) });
    await user.selectOptions(screen.getByLabelText('Repeats'), 'Every month');
    expect(screen.getByLabelText('Repeats')).toHaveAccessibleDescription(/next one is added for Apr 30/);
    await user.type(screen.getByLabelText('Notes'), '  Policy no. AB-123  ');
    await user.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ repeat: 'monthly', notes: 'Policy no. AB-123', dueDate: '2027-03-31' }),
    );
  });

  it('a repeating task needs a due date', async () => {
    const { onSubmit, user } = setup({ initial: makeTask({ title: 'x', dueDate: '2027-01-01', repeat: 'yearly' }) });
    expect(screen.getByLabelText('Repeats')).toHaveValue('yearly');
    await user.click(screen.getByRole('button', { name: 'No date' }));
    await user.click(submitButton());
    expect(await screen.findByText('A repeating task needs a due date')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('"No date" clears the due date', async () => {
    const { onSubmit, user } = setup({ initial: makeTask({ title: 'x', dueDate: '2027-01-01' }) });
    await user.click(screen.getByRole('button', { name: 'No date' }));
    await user.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ dueDate: null }));
  });

  it('pre-fills when editing', () => {
    setup({ initial: makeTask({ title: 'Book MOT', category: 'Car', priority: 'Low', dueDate: '2027-05-01' }) });
    expect(screen.getByLabelText('Title')).toHaveValue('Book MOT');
    expect(screen.getByLabelText('Category')).toHaveValue('Car');
    expect(screen.getByLabelText('Due date')).toHaveValue('2027-05-01');
    expect(screen.getByRole('radio', { name: 'Low' })).toBeChecked();
  });

  it('shows the server’s field errors', async () => {
    const onSubmit = vi.fn(async () => {
      throw new ApiError(400, 'Validation failed', [{ path: 'title', message: 'That title is not allowed' }]);
    });
    const { user } = setup({ onSubmit });
    await user.type(screen.getByLabelText('Title'), 'x');
    await user.click(submitButton());
    expect(await screen.findByText('That title is not allowed')).toBeInTheDocument();
    expect(submitButton()).toBeEnabled();
  });

  it('shows a general error when saving fails', async () => {
    const onSubmit = vi.fn(async () => {
      throw new ApiError(500, 'boom');
    });
    const { user } = setup({ onSubmit });
    await user.type(screen.getByLabelText('Title'), 'x');
    await user.click(submitButton());
    expect(await screen.findByText("Couldn't save the task. Please try again.")).toBeInTheDocument();
  });
});
