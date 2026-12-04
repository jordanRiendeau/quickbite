// Optional: Add global test setup
expect.extend({});

// AsyncStorage's native module is unavailable under Node; use an in-memory stand-in by default.
jest.mock('@react-native-async-storage/async-storage', () => {
  const mem = {};
  return {
    __esModule: true,
    default: {
      getItem: async (k) => (k in mem ? mem[k] : null),
      setItem: async (k, v) => {
        mem[k] = v;
      },
      removeItem: async (k) => {
        delete mem[k];
      },
    },
  };
});
