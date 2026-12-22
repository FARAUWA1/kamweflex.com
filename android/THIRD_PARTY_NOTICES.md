# Third-party notices

## VoiceChanger Android wrapper

- Project: https://github.com/neboyang/VoiceChanger
- Dependency: `com.github.neboyang.VoiceChanger:voicechanger:6d327e9`
- Source commit: `6d327e94e6b553a99b3a8d908b710d8f87456045`
- Wrapper project license: Apache License 2.0 (full text: `app/src/main/assets/licenses/VOICECHANGER-APACHE-2.0.txt`).
- KamweFlex uses the wrapper's low-level real-time `SoundTouch` PCM pitch-shifting API; it does not use the wrapper's recording UI or file-export features.

## SoundTouch native audio library

- Project: https://codeberg.org/soundtouch/soundtouch
- Included by VoiceChanger 2.1.0 as SoundTouch 2.4.1.
- License: GNU Lesser General Public License, version 2.1 (full text: `app/src/main/assets/licenses/SOUNDTOUCH-LGPL-2.1.txt`).
- The AAR loads SoundTouch as the separate `libsoundtouch.so` shared library. The corresponding VoiceChanger/SoundTouch source is available in the upstream repository under `voicechanger/src/main/cpp/soundtouch/`.
- KamweFlex's application source and Android build configuration are available in this repository so the application can be rebuilt against a modified compatible SoundTouch shared library.

These notices identify third-party components and do not change the licenses of the rest of KamweFlex.
