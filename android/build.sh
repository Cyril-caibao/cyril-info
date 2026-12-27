#!/usr/bin/env bash
# CyrilInfo 手工 Android 构建脚本（无需 Gradle / AndroidX）
# 依赖：Android SDK Build-Tools 34.0.0、Platform android-34、JDK 11+、zip、keytool
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"

# 定位 JDK（javac）；d8 / apksigner 需要 java 可执行文件
if ! command -v javac >/dev/null 2>&1; then
  for d in "${JAVA_HOME:-}" /home/user/jdk-17.0.21+9 /usr/lib/jvm/java-17-openjdk-amd64 /usr/lib/jvm/java-11-openjdk-amd64; do
    if [ -n "$d" ] && [ -x "$d/bin/javac" ]; then export JAVA_HOME="$d"; export PATH="$d/bin:$PATH"; break; fi
  done
fi
if ! command -v javac >/dev/null 2>&1; then echo "javac not found; set JAVA_HOME to a JDK 11+ installation" >&2; exit 1; fi
export PATH="$JAVA_HOME/bin:$PATH"
SDK="${ANDROID_SDK_ROOT:-/home/user/android-sdk}"
BT="${BUILD_TOOLS_DIR:-$SDK/build-tools/34.0.0}"
PLATFORM="${ANDROID_PLATFORM:-$SDK/platforms/android-34/android.jar}"
OUT_APK="${OUT_APK:-$ROOT/../CyrilInfo.apk}"
VERSION_CODE="${VERSION_CODE:-17}"
VERSION_NAME="${VERSION_NAME:-1.3.13}"
KEYSTORE="${KEYSTORE:-$ROOT/signing/cyrilinfo-release.jks}"
KS_PASS="${KS_PASS:-cyrilinfo2026}"
KEY_ALIAS="${KEY_ALIAS:-cyrilinfo}"

WORK="$ROOT/build_out"
rm -rf "$WORK"
mkdir -p "$WORK/classes" "$WORK/gen" "$WORK/dex" "$ROOT/signing"

echo "[1/7] aapt2 compile resources"
"$BT/aapt2" compile --dir "$ROOT/res" -o "$WORK/res.zip"

echo "[2/7] aapt2 link (manifest + resources + assets)"
"$BT/aapt2" link \
  -o "$WORK/base.apk" \
  -I "$PLATFORM" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -R "$WORK/res.zip" \
  -A "$ROOT/assets" \
  --java "$WORK/gen" \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  --auto-add-overlay

echo "[3/7] javac"
find "$ROOT/java" "$WORK/gen" -name '*.java' > "$WORK/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 \
  -bootclasspath "$PLATFORM" -classpath "$PLATFORM" \
  -d "$WORK/classes" @"$WORK/sources.txt"

echo "[4/7] d8 (dex)"
find "$WORK/classes" -name '*.class' > "$WORK/classes.txt"
"$BT/d8" --release --min-api 26 --lib "$PLATFORM" --output "$WORK/dex" @"$WORK/classes.txt"

echo "[5/7] package classes.dex"
cp "$WORK/base.apk" "$WORK/unsigned.apk"
(cd "$WORK/dex" && zip -q -u "$WORK/unsigned.apk" classes.dex)

echo "[6/7] zipalign"
"$BT/zipalign" -f -p 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"

echo "[7/7] sign"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v -keystore "$KEYSTORE" -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -alias "$KEY_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=CyrilInfo, OU=CyrilInfo, O=CyrilInfo, L=Shenzhen, ST=Guangdong, C=CN"
fi
"$BT/apksigner" sign \
  --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --min-sdk-version 26 --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT_APK" "$WORK/aligned.apk"

"$BT/apksigner" verify --verbose --print-certs "$OUT_APK"
ls -lh "$OUT_APK"
echo "BUILD OK -> $OUT_APK"