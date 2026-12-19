#!/usr/bin/env node
import fs from "node:fs";

const rtcPath = "android/app/src/main/java/com/kamweflex/app/live/KamweflexLiveRtcManager.kt";
const cameraPath = "android/app/src/main/java/com/kamweflex/app/ui/LiveStageCameraComponents.kt";
const rtc = fs.readFileSync(rtcPath, "utf8");
const camera = fs.readFileSync(cameraPath, "utf8");

function fail(message) {
  console.error(`::error::KamweFlex camera-selection lock failed: ${message}`);
  process.exit(1);
}
function requireText(source, text, label) {
  if (!source.includes(text)) fail(`missing required ${label}: ${text}`);
}
function requireFunction(source, signature, label) {
  const start = source.indexOf(signature);
  if (start < 0) fail(`missing protected function ${label}`);
  const next = source.indexOf("\n    private fun ", start + signature.length);
  return source.slice(start, next < 0 ? source.length : next);
}

const rtcSelector = requireFunction(rtc, "private fun selectWidestCamera2DeviceId", "Camera2 selector");
const cameraXSelector = requireFunction(camera, "private fun selectWidestCameraXId", "CameraX selector");

for (const [name, body] of [["WebRTC/LiveKit", rtcSelector], ["CameraX", cameraXSelector]]) {
  requireText(body, "cameraIdList.mapNotNull", `${name} platform camera enumeration`);
  requireText(body, "SENSOR_INFO_COLOR_FILTER_ARRANGEMENT_MONO", `${name} MONO exclusion`);
  requireText(body, "SENSOR_INFO_COLOR_FILTER_ARRANGEMENT_NIR", `${name} NIR exclusion`);
  requireText(body, "REQUEST_AVAILABLE_CAPABILITIES_LOGICAL_MULTI_CAMERA", `${name} OEM logical-camera preference`);
  requireText(body, "it.logical && !it.isExplicitlyMonochrome()", `${name} logical colour-camera priority`);
}
requireText(rtc, "deviceId = selectWidestCamera2DeviceId(initFacingFront)", "LiveKit initial camera selection");
requireText(rtc, "selectWidestCamera2DeviceId(wantFront)", "LiveKit camera switching selection");
requireText(rtc, "selectWidestCameraDevice(enumerator, preferFront)", "P2P WebRTC camera selection");
requireText(camera, "selectWidestCameraXId(context, useFrontCamera)", "CameraX preview camera selection");
requireText(camera, "Camera2CameraInfo.from(it).cameraId == targetId", "CameraX selected camera ID filter");
requireText(camera, "CameraSelector.DEFAULT_BACK_CAMERA", "platform rear-camera fallback");

console.log("KamweFlex camera-selection lock passed: logical colour camera is preferred; MONO/NIR auxiliary sensors are excluded; LiveKit, P2P WebRTC and CameraX use the protected selection path.");
