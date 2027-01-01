import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { LocalTime } from './LocalTime';

it('shows nothing for a time that does not exist', () => {
  const { container, rerender } = render(<LocalTime value={1e300} format="time" />);
  expect(container.textContent).toBe('');
  rerender(<LocalTime value={Date.UTC(2027, 0, 1)} format="time" />);
  expect(container.textContent).toMatch(/\d/);
});
