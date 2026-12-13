import { NativeModules, TurboModuleRegistry } from "react-native";

type TurboModuleRegistryModule = {
  get: <T>(name: string) => T | null;
  getEnforcing: <T>(name: string) => T;
};

type GlobalWithTurboProxy = typeof globalThis & {
  __turboModuleProxy?: (name: string) => unknown;
};

/**
 * Import src/index in an isolated module graph where "StepCounter" goes through
 * React Native's real TurboModuleRegistry lookup and the target OS Platform module.
 */
function importWithRealStepCounterLookup(
  os: "ios" | "android",
  turboModuleProxy?: (name: string) => unknown
): typeof import("../index") {
  const globalObj = globalThis as GlobalWithTurboProxy;
  const hadProxy = Object.prototype.hasOwnProperty.call(globalObj, "__turboModuleProxy");
  const previousProxy = globalObj.__turboModuleProxy;
  const nativeModules = NativeModules as Record<string, unknown>;
  const hadLegacy = Object.prototype.hasOwnProperty.call(nativeModules, "StepCounter");
  const previousLegacy = nativeModules.StepCounter;

  if (turboModuleProxy === undefined) {
    delete globalObj.__turboModuleProxy;
  } else {
    globalObj.__turboModuleProxy = turboModuleProxy;
  }
  delete nativeModules.StepCounter;

  const getMock = TurboModuleRegistry.get as jest.Mock;
  const getEnforcingMock = TurboModuleRegistry.getEnforcing as jest.Mock;
  const defaultGet = getMock.getMockImplementation();
  const defaultGetEnforcing = getEnforcingMock.getMockImplementation();

  try {
    let imported: typeof import("../index") | undefined;
    jest.isolateModules(() => {
      const platformModule = jest.requireActual(
        os === "ios"
          ? "react-native/Libraries/Utilities/Platform.ios"
          : "react-native/Libraries/Utilities/Platform.android"
      );
      jest.doMock("react-native/Libraries/Utilities/Platform", () => platformModule);

      const actualRegistry = jest.requireActual<TurboModuleRegistryModule>(
        "react-native/Libraries/TurboModule/TurboModuleRegistry"
      );

      getMock.mockImplementation((name: string) =>
        name === "StepCounter" ? actualRegistry.get(name) : defaultGet?.(name)
      );
      getEnforcingMock.mockImplementation((name: string) =>
        name === "StepCounter" ? actualRegistry.getEnforcing(name) : defaultGetEnforcing?.(name)
      );

      imported = require("../index") as typeof import("../index");
    });

    if (!imported) {
      throw new Error("Expected isolated import of src/index to return exports");
    }
    return imported;
  } finally {
    jest.dontMock("react-native/Libraries/Utilities/Platform");
    if (defaultGet) {
      getMock.mockImplementation(defaultGet);
    } else {
      getMock.mockReset();
    }
    if (defaultGetEnforcing) {
      getEnforcingMock.mockImplementation(defaultGetEnforcing);
    } else {
      getEnforcingMock.mockReset();
    }
    if (hadProxy) {
      globalObj.__turboModuleProxy = previousProxy;
    } else {
      delete globalObj.__turboModuleProxy;
    }
    if (hadLegacy) {
      nativeModules.StepCounter = previousLegacy;
    } else {
      delete nativeModules.StepCounter;
    }
  }
}

function captureImportError(
  os: "ios" | "android",
  turboModuleProxy?: (name: string) => unknown
): Error {
  try {
    importWithRealStepCounterLookup(os, turboModuleProxy);
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    return error as Error;
  }
  throw new Error(`Expected importing src/index on ${os} to throw when StepCounter is missing`);
}

describe("missing native StepCounter registration", () => {
  it("throws actionable iOS linking and Expo Go diagnostics on import when unregistered", () => {
    const error = captureImportError("ios");

    expect(error.message).toContain("react-native-step-counter-newarch");
    expect(error.message).toContain("StepCounter");
    expect(error.message).toContain("pod install");
    expect(error.message).toContain("Expo Go");
    expect(error.message).not.toContain("Android");
    expect(error.message).not.toContain("TurboModuleRegistry.getEnforcing");
  });

  it("throws actionable Android linking and Expo Go diagnostics on import when unregistered", () => {
    const error = captureImportError("android");

    expect(error.message).toContain("react-native-step-counter-newarch");
    expect(error.message).toContain("StepCounter");
    expect(error.message).toContain("Android");
    expect(error.message).toContain("Expo Go");
    expect(error.message).not.toContain("pod install");
    expect(error.message).not.toContain("TurboModuleRegistry.getEnforcing");
  });

  it.each(["ios", "android"] as const)(
    "throws the same actionable diagnostics on %s when TurboModule proxy returns null",
    (os) => {
      const proxy = jest.fn(() => null);
      const error = captureImportError(os, proxy);

      expect(proxy).toHaveBeenCalledWith("StepCounter");
      expect(error.message).toContain("react-native-step-counter-newarch");
      expect(error.message).toContain("Expo Go");
      if (os === "ios") {
        expect(error.message).toContain("pod install");
      } else {
        expect(error.message).toContain("Android");
      }
    }
  );

  it("imports normally and keeps all public exports when StepCounter is registered", () => {
    const registeredModule = {
      isStepCountingSupported: jest.fn(),
      startStepCounterUpdate: jest.fn(),
      startStepCounterUpdateWithSession: jest.fn(),
      stopStepCounterUpdate: jest.fn(),
      onStepCounterUpdate: jest.fn(() => ({ remove: jest.fn() })),
      onStepDetected: jest.fn(() => ({ remove: jest.fn() })),
      onErrorOccurred: jest.fn(() => ({ remove: jest.fn() })),
      onStepsSensorInfo: jest.fn(() => ({ remove: jest.fn() })),
    };

    const mod = importWithRealStepCounterLookup("ios", (name) =>
      name === "StepCounter" ? registeredModule : null
    );

    expect(Object.keys(mod).sort()).toEqual([
      "NAME",
      "VERSION",
      "createStepCountFilter",
      "isStepCountingSupported",
      "onErrorOccurred",
      "onStepCounterUpdate",
      "onStepDetected",
      "onStepsSensorInfo",
      "parseStepData",
      "startStepCounterUpdate",
      "stopStepCounterUpdate",
    ]);
    expect(mod.NAME).toBe("StepCounter");
    expect(mod.VERSION).toBe("0.5.0");
    expect(typeof mod.isStepCountingSupported).toBe("function");
    expect(typeof mod.startStepCounterUpdate).toBe("function");
    expect(typeof mod.stopStepCounterUpdate).toBe("function");
    expect(typeof mod.parseStepData).toBe("function");
    expect(typeof mod.createStepCountFilter).toBe("function");
    expect(typeof mod.onStepCounterUpdate).toBe("function");
    expect(typeof mod.onStepDetected).toBe("function");
    expect(typeof mod.onErrorOccurred).toBe("function");
    expect(typeof mod.onStepsSensorInfo).toBe("function");

    mod.stopStepCounterUpdate();
    expect(registeredModule.stopStepCounterUpdate).toHaveBeenCalledTimes(1);
  });
});
