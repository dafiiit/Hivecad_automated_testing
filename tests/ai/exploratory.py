"""AI-driven exploratory test runner for HiveCAD.

This runner reads the real HiveCAD feature specification from the sibling app
repository and asks browser-use to walk through each feature.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from langchain_openai import ChatOpenAI

from browser_use import Agent


ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / '.env')

APP_DIR = (ROOT_DIR / os.environ.get('APP_DIR', '../HiveCAD')).resolve()
BASE_URL = os.environ.get('APP_BASE_URL', 'http://localhost:8080')
AI_MODEL = os.environ.get('AI_MODEL', 'nvidia/nemotron-nano-12b-v2-vl:free')
OPENROUTER_API_KEY = os.environ.get('OPENROUTER_API_KEY', '').strip()
LOCAL_MODEL_ADDRESS = os.environ.get('LOCAL_MODEL_ADDRESS', '').strip()
LOCAL_MODEL_NAME = os.environ.get('LOCAL_MODEL_NAME', AI_MODEL).strip()
REPORTS_DIR = ROOT_DIR / 'reports' / 'ai'
REPORTS_DIR.mkdir(parents=True, exist_ok=True)

FEATURE_CANDIDATES = [
    APP_DIR / 'FEATURELIST.md',
    APP_DIR / 'FEATURE_LIST.md',
]


def resolve_feature_list_path() -> Path:
    for path in FEATURE_CANDIDATES:
        if path.exists():
            return path
    tried = ', '.join(str(path) for path in FEATURE_CANDIDATES)
    raise FileNotFoundError(f'No feature list found. Tried: {tried}')


def parse_feature_list(path: Path) -> list[dict[str, Any]]:
    content = path.read_text(encoding='utf-8')
    sections = re.split(r'^##\s+Feature\s+\d+\s*[-–]\s*', content, flags=re.MULTILINE)
    features: list[dict[str, Any]] = []

    for section in sections[1:]:
        lines = [line.rstrip() for line in section.strip().splitlines() if line.strip()]
        if not lines:
            continue

        name = lines[0].strip()
        test_cases: list[str] = []
        edge_cases: list[str] = []
        current: list[str] | None = None

        for line in lines[1:]:
            if re.match(r'^###\s+Test Cases', line, re.IGNORECASE):
                current = test_cases
                continue
            if re.match(r'^###\s+Edge Cases', line, re.IGNORECASE):
                current = edge_cases
                continue
            if current is not None and re.match(r'^- \[ \]', line):
                current.append(re.sub(r'^- \[ \]\s*', '', line).strip())

        features.append({
            'feature': name,
            'test_cases': test_cases,
            'edge_cases': edge_cases,
        })

    return features


def build_llm() -> ChatOpenAI:
    if OPENROUTER_API_KEY:
        return ChatOpenAI(
            base_url='https://openrouter.ai/api/v1',
            api_key=OPENROUTER_API_KEY,
            model=AI_MODEL,
            temperature=0,
        )

    if LOCAL_MODEL_ADDRESS:
        base_url = LOCAL_MODEL_ADDRESS.rstrip('/')
        if not base_url.endswith('/v1'):
            base_url = f'{base_url}/v1'
        return ChatOpenAI(
            base_url=base_url,
            api_key='local-model',
            model=LOCAL_MODEL_NAME,
            temperature=0,
        )

    raise RuntimeError('No AI model configured. Set OPENROUTER_API_KEY or LOCAL_MODEL_ADDRESS.')


async def test_feature(feature: dict[str, Any], llm: ChatOpenAI) -> dict[str, Any]:
    feature_name = feature['feature']
    test_case_lines = '\n'.join(f'- {item}' for item in feature['test_cases']) or '- No explicit scripted test cases listed.'
    edge_case_lines = '\n'.join(f'- {item}' for item in feature['edge_cases']) or '- No explicit edge cases listed.'

    task = f"""
You are a QA engineer testing HiveCAD at {BASE_URL}.

Feature under test: {feature_name}

Primary test cases:
{test_case_lines}

Edge cases:
{edge_case_lines}

Testing rules:
1. Navigate through the UI and verify as many listed behaviors as the current app state allows.
2. If the app is in offline mode, still continue with workspace/editor behaviors and note that auth/cloud coverage was unavailable.
3. If authentication or PAT setup blocks deeper coverage, record that clearly instead of guessing.
4. Finish with valid JSON only in this shape:
{{
  "feature": "{feature_name}",
  "results": [
    {{"item": "what was checked", "status": "PASS|FAIL|BLOCKED", "notes": "what happened"}}
  ],
  "overall": "PASS|FAIL|BLOCKED",
  "critical_issues": ["bug summary"]
}}
""".strip()

    result: dict[str, Any] = {
        'feature': feature_name,
        'status': 'ERROR',
        'raw_output': '',
        'parsed': None,
        'timestamp': datetime.now().isoformat(),
    }

    try:
        agent = Agent(task=task, llm=llm)
        history = await agent.run(max_steps=35)
        final_output = history.final_result() if hasattr(history, 'final_result') else str(history)
        result['raw_output'] = final_output or ''

        match = re.search(r'\{[\s\S]*\}', result['raw_output'])
        if match:
            parsed = json.loads(match.group(0))
            result['parsed'] = parsed
            result['status'] = parsed.get('overall', 'UNKNOWN')
        else:
            result['status'] = 'UNKNOWN'
    except Exception as exc:  # noqa: BLE001
        result['status'] = 'ERROR'
        result['raw_output'] = str(exc)

    return result


def save_report(results: list[dict[str, Any]]) -> Path:
    timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    report_path = REPORTS_DIR / f'ai_test_report_{timestamp}.json'
    report = {
        'timestamp': datetime.now().isoformat(),
        'base_url': BASE_URL,
        'model_used': AI_MODEL if OPENROUTER_API_KEY else LOCAL_MODEL_NAME,
        'feature_list': str(resolve_feature_list_path()),
        'total_features': len(results),
        'passed': sum(1 for item in results if item['status'] == 'PASS'),
        'failed': sum(1 for item in results if item['status'] == 'FAIL'),
        'blocked': sum(1 for item in results if item['status'] == 'BLOCKED'),
        'errors': sum(1 for item in results if item['status'] == 'ERROR'),
        'results': results,
    }
    report_path.write_text(json.dumps(report, indent=2), encoding='utf-8')
    return report_path


async def main() -> None:
    feature_list_path = resolve_feature_list_path()
    print(f'Reading feature list from: {feature_list_path}')
    features = parse_feature_list(feature_list_path)
    if not features:
        raise RuntimeError('Feature list is empty or could not be parsed.')

    llm = build_llm()
    results: list[dict[str, Any]] = []

    for feature in features:
        print(f"\n{'=' * 60}")
        print(f"AI exploratory test: {feature['feature']}")
        print(f"{'=' * 60}")
        result = await test_feature(feature, llm)
        results.append(result)
        print(f"Result: {result['status']}")

    report_path = save_report(results)
    print(f'AI report saved to: {report_path}')

    failed = sum(1 for item in results if item['status'] in {'FAIL', 'ERROR'})
    if failed:
        raise SystemExit(1)


if __name__ == '__main__':
    asyncio.run(main())