import os
import httpx


def _build_fallback_hints(
    problem_title: str,
    problem_statement: str,
    language: str,
    code: str,
    verdict: str | None,
    error_message: str | None,
) -> list[str]:
    hints: list[str] = []
    stripped = code.strip()
    stmt_lower = problem_statement.lower()

    # 1. Code & I/O sanity checks
    if not stripped or "Hello, RunBox!" in code or len(stripped.splitlines()) <= 2:
        if language == "Python":
            hints.append(
                f"Start by reading standard input in Python using `input()` or `sys.stdin.read().split()` to parse the inputs for '{problem_title}'."
            )
        elif language == "C++":
            hints.append(
                f"Start by reading standard input with `cin >> ...` (or `getline` for strings) and printing the result with `cout` for '{problem_title}'."
            )
        else:
            hints.append(
                f"Make sure your entry point is `public class Main` and read input with `Scanner(System.in)` or `BufferedReader` for '{problem_title}'."
            )

    # 2. Verdict-specific guidance
    if verdict == "CE":
        hints.append(
            f"Fix the {language} compilation error first: {(error_message or 'check syntax, braces, types, and imports')[:180]}."
        )
    elif verdict == "TLE":
        hints.append(
            f"Your solution exceeded the time limit on '{problem_title}'. Replace nested O(N^2) loops with a single pass, sorting, or a hash map/set."
        )
    elif verdict == "RE":
        hints.append(
            f"Runtime error ({(error_message or 'unexpected crash')[:140]}). Check for empty input, division by zero, or out-of-bounds indexing."
        )
    elif verdict == "WA":
        hints.append(
            f"Your output didn't match for '{problem_title}'. Trace your code on the sample input and verify exact formatting (uppercase/lowercase, spaces, newlines)."
        )

    # 3. Statement-specific clues
    if "yes or no" in stmt_lower or "yes if" in stmt_lower:
        hints.append("Verify you print exact uppercase `YES` or `NO` (not `Yes`/`True`) for every branch.")
    if "decimal places" in stmt_lower or "rounded to" in stmt_lower:
        hints.append("Format floating-point output to the exact number of decimal places required (e.g., `f\"{ans:.2f}\"` in Python or `fixed << setprecision(2)` in C++).")
    if "space-separated" in stmt_lower:
        hints.append("When printing space-separated values, ensure each item is printed in the exact requested order with single spaces between elements.")
    if "sorted" in stmt_lower or "array" in stmt_lower or "n integers" in stmt_lower:
        hints.append("Check boundary cases for arrays: `N = 0` or `N = 1`, negative numbers, duplicate elements, and already-sorted input.")

    # 4. General problem-solving fallback
    hints.append(
        f"Re-read '{problem_title}' constraints and test edge values (0, 1, negatives, and maximum/minimum inputs) step by step."
    )

    # Deduplicate while preserving order
    unique: list[str] = []
    for h in hints:
        if h not in unique:
            unique.append(h)
    return unique


def _fallback_hint(
    problem_title: str,
    problem_statement: str,
    language: str,
    code: str,
    verdict: str | None,
    error_message: str | None,
    previous_hints: list[str],
) -> str:
    candidates = _build_fallback_hints(
        problem_title, problem_statement, language, code, verdict, error_message
    )
    for candidate in candidates:
        if candidate not in previous_hints:
            return candidate
    idx = len(previous_hints) % len(candidates)
    return f"{candidates[idx]} (Tip: set GEMINI_API_KEY or OPENAI_API_KEY in the API terminal for deeper AI-generated hints.)"


async def generate_hint(
    problem_title: str,
    problem_statement: str,
    language: str,
    code: str,
    verdict: str | None = None,
    error_message: str | None = None,
    previous_hints: list[str] | None = None,
) -> tuple[str, str]:
    prev = previous_hints or []
    prev_block = (
        "\nEarlier hints already shown (DO NOT repeat these; give a new, deeper hint):\n"
        + "\n".join(f"- {h}" for h in prev[-5:])
        if prev
        else ""
    )

    prompt = (
        f"You are a concise competitive programming tutor.\n"
        f"Problem: {problem_title}\nStatement: {problem_statement}\n"
        f"Language: {language}\nLast verdict: {verdict or 'Not submitted yet'}\n"
        f"Error/Diff: {error_message or 'None'}\n"
        f"Hint number requested: {len(prev) + 1}{prev_block}\n"
        f"User Code:\n```\n{code[:3000]}\n```\n"
        f"Give 1-2 short, actionable hints without giving the full solution code."
    )

    gemini_key = os.environ.get("GEMINI_API_KEY")
    if gemini_key:
        model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                resp = await client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.7},
                    },
                )
                if resp.is_success:
                    text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    return text.strip(), f"gemini:{model}"
                print(f"[AI_HINT] Gemini error {resp.status_code}: {resp.text[:200]}", flush=True)
        except Exception as exc:
            print(f"[AI_HINT] Gemini request failed: {exc}", flush=True)

    openai_key = os.environ.get("OPENAI_API_KEY")
    if openai_key:
        base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1")
        model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                resp = await client.post(
                    f"{base_url}/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={
                        "model": model,
                        "messages": [{"role": "user", "content": prompt}],
                        "max_tokens": 220,
                        "temperature": 0.7,
                    },
                )
                if resp.is_success:
                    text = resp.json()["choices"][0]["message"]["content"]
                    return text.strip(), f"openai:{model}"
                print(f"[AI_HINT] OpenAI error {resp.status_code}: {resp.text[:200]}", flush=True)
        except Exception as exc:
            print(f"[AI_HINT] OpenAI request failed: {exc}", flush=True)

    return (
        _fallback_hint(
            problem_title,
            problem_statement,
            language,
            code,
            verdict,
            error_message,
            prev,
        ),
        "rule-based-fallback",
    )