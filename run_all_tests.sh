#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if [[ -f .env ]]; then
  set -a
  source .env
  set +a
fi

APP_BASE_URL="${APP_BASE_URL:-http://localhost:8080}"
ENABLE_AI_TESTS="${ENABLE_AI_TESTS:-auto}"

mkdir -p reports/ai reports/playwright-artifacts reports/screenshots reports/playwright-report

echo "Checking that HiveCAD is reachable at ${APP_BASE_URL}..."
for attempt in {1..15}; do
  if curl -sf "${APP_BASE_URL}" > /dev/null 2>&1; then
    echo "HiveCAD is up."
    break
  fi

  if [[ "$attempt" -eq 15 ]]; then
    echo "ERROR: HiveCAD is not reachable at ${APP_BASE_URL}."
    echo "Start the app from /Users/davidmetzler/Documents/Github/HiveCAD first."
    exit 1
  fi

  echo "Attempt ${attempt}/15: waiting for app..."
  sleep 2
done

echo
echo "=============================="
echo "STEP 1: Playwright"
echo "=============================="
npx playwright test || PLAYWRIGHT_FAILED=1

run_ai_tests() {
  if [[ ! -d venv ]]; then
    echo "Skipping AI tests: venv directory is missing."
    return 0
  fi

  if [[ ! -f requirements.txt ]]; then
    echo "Skipping AI tests: requirements.txt is missing."
    return 0
  fi

  if [[ -z "${OPENROUTER_API_KEY:-}" && -z "${LOCAL_MODEL_ADDRESS:-}" ]]; then
    echo "Skipping AI tests: no OpenRouter key or local model endpoint configured."
    return 0
  fi

  source venv/bin/activate
  python tests/ai/exploratory.py
}

echo
echo "=============================="
echo "STEP 2: AI exploratory"
echo "=============================="

if [[ "$ENABLE_AI_TESTS" == "false" ]]; then
  echo "AI tests disabled by ENABLE_AI_TESTS=false"
elif [[ "$ENABLE_AI_TESTS" == "true" ]]; then
  run_ai_tests || AI_FAILED=1
else
  run_ai_tests || AI_FAILED=1
fi

echo
echo "=============================="
echo "ALL TESTS COMPLETE"
echo "=============================="
echo "Playwright HTML report: reports/playwright-report/index.html"
echo "AI JSON reports:       reports/ai/"

if [[ "${PLAYWRIGHT_FAILED:-0}" -eq 1 || "${AI_FAILED:-0}" -eq 1 ]]; then
  exit 1
fi