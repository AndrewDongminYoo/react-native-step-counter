# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

`react-native-step-counter-newarch` is a React Native **TurboModule library** that tracks step counts using native device sensors. It uses the **New Architecture** (Fabric/TurboModules) and is built with `react-native-builder-bob`.

- iOS: Uses `CMPedometer` (CoreMotion) and `SOMotionDetecter`
- Android: Uses the hardware step counter sensor (API 19+) with accelerometer fallback

## Monorepo Structure

This is a Yarn workspace monorepo (Yarn 4.x):

- **Root** — library source, native modules, build configuration
- **`example/`** — standalone React Native app that demonstrates and tests the library

The example app uses the local library via workspace resolution. Native code changes require a full rebuild of the example app.

## Commands

All commands are run from the root directory unless noted.

### Development

```sh
yarn                        # Install dependencies for all workspaces
yarn prepare                # Build the library (runs bob build → outputs to lib/)
yarn typecheck              # TypeScript type check (tsc --noEmit)
trunk check                 # Lint with Trunk (the linters enabled in .trunk/trunk.yaml)
trunk fmt                   # Auto-fix lint issues
yarn test                   # Run unit tests (jest --runInBand --no-watchman; same command CI runs)
yarn test path/to/file.test.ts  # Run a single test file
```

### Example App

```sh
yarn example start          # Start Metro bundler
yarn example android        # Run on Android device/emulator
yarn example ios            # Run on iOS simulator
yarn example build:android  # Build Android APK (arm64-v8a, no daemon)
yarn example build:ios      # Build iOS in Debug mode
```

### Clean Build Artifacts

```sh
yarn clean                  # Remove android/build, example/android/build, example/android/app/build, example/ios/build, example/ios/Pods, lib/
```

### iOS Setup (after native changes)

```sh
cd example && bundle exec pod install --project-directory=ios
```

### Release

```sh
yarn release-it             # Bump version, generate CHANGELOG, commit/tag/push, publish to npm and GitHub
```

Config in `.release-it.json`. Uses `@release-it/conventional-changelog` with conventional commits preset. Runs `npm run prepare` after version bump automatically.

## Architecture

### JavaScript Layer (`src/`)

- **`src/NativeStepCounter.ts`** — TurboModule spec definition. Defines the `Spec` interface registered as `"StepCounter"` via `TurboModuleRegistry.get`. Exports `StepCountData` type and constants (`NAME`, `VERSION`, `eventName`).
- **`src/index.tsx`** — Public API. Verifies native `"StepCounter"` registration on import with platform-specific linking and Expo Go diagnostics, uses the native module’s generated Codegen event subscriptions, and exposes:
  - `isStepCountingSupported()` → Promise with `{ supported, granted }`
  - `startStepCounterUpdate(start, callback, onError?)` → returns an owned `EventSubscription`; removing the current handle stops native producers, while stale or repeated removal cannot stop a replacement; the optional error callback receives only that session’s errors
  - `stopStepCounterUpdate()` → removes only the subscription created by the most recent `startStepCounterUpdate` (tracked as `_activeSubscription`) and stops native updates; external listeners are left intact
  - `parseStepData(data)` → transforms raw `StepCountData` into human-readable `ParsedStepCountData`
  - `createStepCountFilter(options?)` → compares cumulative steps with elapsed session measurement time (`minimumStepIntervalMs`, default 250), preserving valid delayed batches and rebasing demonstrated impossible totals. It rejects invalid/stale/decreasing same-session data, resets adjustments at newer start dates or backend switches, and retires previous backends until the next session. Recreate the filter for indistinguishable restarts or counter resets.

### Native Layer

**iOS (`ios/`)**:

- `StepCounter.h / .mm` — Main Objective-C module. Implements `isStepCountingSupported`, `startStepCounterUpdate`, `stopStepCounterUpdate`. Uses `CMPedometer` for step data and `SOMotionDetecter` for motion detection. Uses `NativeStepCounterSpecBase` generated emitters; errors are serializable `{ code, message, platform, sessionId, operation, fatal }` with optional native detail strings. The native-only historical query and motion-start helpers remain internal.
- `SOMotionDetecter.h / .m` — Motion detection helper used by the iOS module.
- New Architecture support via `#ifdef RCT_NEW_ARCH_ENABLED` guard with `NativeStepCounterSpecJSI`.

**Android (`android/src/main/java/com/stepcounter/`)**:

- `StepCounterModule.kt` — Extends `NativeStepCounterSpec`. Refreshes actual sensors and permission at each start, preferring the hardware counter with accelerometer fallback. Both backends require `ACTIVITY_RECOGNITION` on API 29+ under the package consent policy; API 24–28 needs no activity runtime grant. The existing Android runtime `working` field tracks successful registration, while the public JS capability type stays `{ supported, granted }`.
- `StepCounterPackage.kt` — Standard RN package registration.
- `services/SensorListenService.kt` — Abstract base for sensor services; registers with `SensorManager` and sends typed payloads through the module’s generated emitters.
- `services/StepCounterService.kt` — Uses `TYPE_STEP_COUNTER` hardware sensor (API 19+).
- `services/AccelerometerService.kt` — Fallback for devices without hardware step counter; processes raw accelerometer data.
- `utils/AndroidVersionHelper.kt` — API level compatibility checks.
- `utils/SensorFusionMath.kt` — Vector math utilities for accelerometer-based step detection.
- Min SDK: 24, Target/Compile SDK: 36, Kotlin 2.0.21.

### Build System

- **`react-native-builder-bob`** — Builds library to `lib/` in two targets: ESM module (`lib/module/`) and TypeScript declarations (`lib/typescript/`).
- **Codegen** — Configured via `codegenConfig` in `package.json` (name: `StepCounterSpec`, type: `modules`, Java package: `com.stepcounter`).
- **Trunk** — Runs every linter and security scanner. The `lint.enabled` list in `.trunk/trunk.yaml` is the only list of which ones run; do not copy it here. ESLint is one of them and reads `eslint.config.mjs`, so there is no `lint` script. Run via `trunk` CLI, not via yarn scripts.

## Testing

Jest is configured in `jest.config.js` (preset: `@react-native/jest-preset`). `jest.setup.ts` mocks `TurboModuleRegistry.get` and `TurboModuleRegistry.getEnforcing` globally, returning stubs for native modules. Tests live under `src/__tests__/` (`index.test.ts`, `missing-module.test.ts`, `payload-contract.test.ts`, `session-errors.test.ts`) and `example/src/__tests__/` (`App.test.tsx`, `LogCat.test.tsx`, `permission.test.ts`, `benchmark.test.ts`) — a single root Jest run covers both.

The `jest-config` package is used in `jest.config.js` for default `moduleFileExtensions`. `modulePathIgnorePatterns` excludes `example/node_modules` and `lib/`.

## Compatibility

- **v0.3.0+**: New Architecture (TurboModule/Fabric) is **required**. The library no longer supports the legacy bridge architecture.
- **Supported runtime**: RN `~0.88.0` / React `~19.3.0`; minimum and current clean-consumer CI both use RN 0.88.0 / React 19.3.1.
- **Compatibility details**: See [native compatibility](docs/native-compatibility.md) for migration, toolchains and verification limits. Expo Go and other RN minor lines are outside the validated range.
- For legacy architecture support, use a version prior to v0.3.0.

## Key Conventions

- **Node version**: `lts/jod` (Node 22 LTS; see `.nvmrc`)
- **Package manager**: Yarn 4.x for this workspace. The disposable standalone compatibility consumer uses npm to test tarball installation outside workspace resolution.
- TypeScript strict mode is enabled with `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`.
- Generated event subscriptions: `onStepCounterUpdate`, `onStepDetected`, `onErrorOccurred`, `onStepsSensorInfo`. Independent listeners do not own sensor teardown. The old internal `eventName` constant is retained for source compatibility only; manual `StepCounter.*` device-emitter routing is removed. See README typed-event migration guidance.
- **Timestamp flow**: JS passes `Date.getTime()` (Unix **milliseconds**) to native via `startStepCounterUpdate`. Native auto-normalizes the incoming value (accepts both milliseconds and seconds) and returns `startDate`/`endDate` in `StepCountData` as Unix timestamps in **milliseconds**.
- `parseStepData` assumes a daily goal of 10,000 steps and calculates calories as `steps * 0.045 kCal`.

## Editing Native Code

- **Xcode**: Open `example/ios/StepCounterExample.xcworkspace`. Library files are under `Pods > Development Pods > react-native-step-counter-newarch`.
- **Android Studio**: Open `example/android`. Library files appear under `react-native-step-counter-newarch`.
- After any native change, rebuild the example app (`yarn example android` or `yarn example ios`).

Native iOS callback regressions run with `bash tests/ios/run-session-tests.sh` on macOS with Xcode selected.
The XCTest bundle compiles the actual `ios/StepCounter.mm` and `ios/SOMotionDetecter.m` with Core Motion and React Native boundary doubles; it checks session ownership, delayed success/error delivery, early live updates, invalidation, emission/stop ordering, aligned metric/date baselines, missing metrics, query fallback, monotonic corrections, final observation teardown, motion callback release and stale queued delivery.
It does not validate hardware delivery or React Native integration; native iOS CI also builds the example against the real SDK and bridge.
