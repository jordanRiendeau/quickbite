import { createDebounce } from '@/lib/debounce';

describe('createDebounce', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('batches rapid calls into the latest one', () => {
    const fn = jest.fn();
    const debounced = createDebounce(fn, 1000);

    debounced('a');
    debounced('b');
    jest.advanceTimersByTime(1000);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('b');
  });

  test('flush runs the pending call immediately and only once', () => {
    const fn = jest.fn();
    const debounced = createDebounce(fn, 1000);

    debounced('x');
    debounced.flush();
    jest.advanceTimersByTime(2000);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('x');
  });

  test('flush with nothing pending does nothing', () => {
    const fn = jest.fn();
    createDebounce(fn, 1000).flush();
    expect(fn).not.toHaveBeenCalled();
  });
});
