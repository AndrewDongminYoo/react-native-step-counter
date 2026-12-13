import { TurboModuleRegistry } from "react-native";

// jest.mock factories are hoisted and cannot reference out-of-scope variables,
// so all helpers and objects are defined inside the factory.
jest.mock("react-native/Libraries/TurboModule/TurboModuleRegistry", () => {
  /**
   * A Proxy that responds to any property access with jest.fn().
   * Used for TurboModuleRegistry.get() so internal RN subsystems
   * (Keyboard, NativeAnimated, AppState, …) don't throw when they
   * call methods that aren't explicitly mocked.
   *
   * The Dimensions constant is pre-seeded because StyleSheet.create()
   * calls NativeDeviceInfo.getConstants() at module evaluation time.
   */
  const makeAnyMock = () =>
    new Proxy(
      {
        getConstants: jest.fn().mockReturnValue({
          Dimensions: {
            screen: { width: 375, height: 667, scale: 1, fontScale: 1 },
            window: { width: 375, height: 667, scale: 1, fontScale: 1 },
          },
        }),
      },
      {
        get(target, prop: string | symbol) {
          if (prop in target) return target[prop as keyof typeof target];
          if (typeof prop === "string") return jest.fn();
          return undefined;
        },
      }
    );

  const makeStepCounterMock = () => ({
    getConstants: jest.fn().mockReturnValue({
      Dimensions: {
        screen: { width: 375, height: 667, scale: 1, fontScale: 1 },
        window: { width: 375, height: 667, scale: 1, fontScale: 1 },
      },
    }),
    onStepCounterUpdate: jest.fn(() => ({ remove: jest.fn() })),
    onStepDetected: jest.fn(() => ({ remove: jest.fn() })),
    onErrorOccurred: jest.fn(() => ({ remove: jest.fn() })),
    onStepsSensorInfo: jest.fn(() => ({ remove: jest.fn() })),
    isStepCountingSupported: jest.fn(),
    startStepCounterUpdate: jest.fn(),
    startStepCounterUpdateWithSession: jest.fn(),
    stopStepCounterUpdate: jest.fn(),
    isSupported: jest.fn(),
    startObserving: jest.fn(),
    stopObserving: jest.fn(),
  });

  const defaultStepCounterMock = makeStepCounterMock();

  return {
    // get() feeds internal RN modules (Keyboard, NativeAnimated, DeviceInfo, …)
    // and our StepCounter native spec lookup.
    get: jest
      .fn()
      .mockImplementation((name: string) =>
        name === "StepCounter" ? defaultStepCounterMock : makeAnyMock()
      ),

    // getEnforcing() is used by internal RN modules such as NativeDeviceInfo.
    getEnforcing: jest.fn().mockReturnValue(makeStepCounterMock()),
  };
});

beforeEach(() => {
  // Reset to a fresh stub before every test so call counts start at zero.
  const stepCounterStub = {
    getConstants: jest.fn().mockReturnValue({
      Dimensions: {
        screen: { width: 375, height: 667, scale: 1, fontScale: 1 },
        window: { width: 375, height: 667, scale: 1, fontScale: 1 },
      },
    }),
    onStepCounterUpdate: jest.fn(() => ({ remove: jest.fn() })),
    onStepDetected: jest.fn(() => ({ remove: jest.fn() })),
    onErrorOccurred: jest.fn(() => ({ remove: jest.fn() })),
    onStepsSensorInfo: jest.fn(() => ({ remove: jest.fn() })),
    isStepCountingSupported: jest.fn(),
    startStepCounterUpdate: jest.fn(),
    startStepCounterUpdateWithSession: jest.fn(),
    stopStepCounterUpdate: jest.fn(),
    isSupported: jest.fn(),
    startObserving: jest.fn(),
    stopObserving: jest.fn(),
  };

  const makeAnyMock = () =>
    new Proxy(
      {
        getConstants: jest.fn().mockReturnValue({
          Dimensions: {
            screen: { width: 375, height: 667, scale: 1, fontScale: 1 },
            window: { width: 375, height: 667, scale: 1, fontScale: 1 },
          },
        }),
      },
      {
        get(target, prop: string | symbol) {
          if (prop in target) return target[prop as keyof typeof target];
          if (typeof prop === "string") return jest.fn();
          return undefined;
        },
      }
    );

  (TurboModuleRegistry.get as jest.Mock).mockImplementation((name: string) =>
    name === "StepCounter" ? stepCounterStub : makeAnyMock()
  );
  (TurboModuleRegistry.getEnforcing as jest.Mock).mockReturnValue(stepCounterStub);
});
