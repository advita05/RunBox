import os
import subprocess
import time
import uuid

print(">>> judge.py loaded <<<", flush=True)
IMAGES = {
    "Python": "runbox-python",
    "C++": "runbox-cpp",
    "Java": "runbox-java",
}


def start_container(code_dir, language):
    """Starts an isolated container for this submission, mounting code_dir."""
    image = IMAGES.get(language)
    if image is None:
        return None, "Unsupported language"

    name = f"runbox-{uuid.uuid4().hex[:12]}"

    cmd = [
        "docker",
        "run",
        "-d",
        "--rm",
        "--name",
        name,
        "--network",
        "none",
        "--memory",
        "256m",
        "--memory-swap",
        "256m",
        "--cpus",
        "1",
        "--pids-limit",
        "64",
        "--security-opt",
        "no-new-privileges:true",
        "--cap-drop",
        "ALL",
        "--user",
        "65534:65534",
        "-e",
        "HOME=/tmp",
        "-v",
        f"{code_dir}:/code",
        "-w",
        "/code",
        image,
        "sleep",
        "300",  # safety net; stopped explicitly in finally
    ]

    result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)

    if result.returncode != 0:
        return None, result.stderr.decode("utf-8", errors="replace")

    return name, ""


def stop_container(name):
    if not name:
        return
    subprocess.run(
        ["docker", "rm", "-f", name],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def compile_code(container_name, filename, language, timeout_sec=15):
    if language == "Python":
        return True, ""
    if language == "C++":
        inner_args = ["g++", "-std=c++17", "-O2", filename, "-o", "program"]
    elif language == "Java":
        inner_args = ["javac", "Main.java"]
    else:
        return False, "Unsupported language"

    cmd = ["docker", "exec", container_name, *inner_args]

    try:
        result = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=timeout_sec,
        )
    except subprocess.TimeoutExpired:
        return False, "Compilation timed out"

    if result.returncode != 0:
        return False, result.stderr.decode("utf-8", errors="replace")[:2000]

    return True, ""


def run_single_test(container_name, filename, input_data, time_limit_sec, language):
    if language == "Python":
        inner_args = ["python", filename]
    elif language == "C++":
        inner_args = ["./program"]
    elif language == "Java":
        inner_args = ["java", "-Xmx200m", "Main"]
    else:
        return {"verdict": "RE", "output": "Unsupported language", "runtime_sec": 0}

    cmd = ["docker", "exec", "-i", container_name, *inner_args]

    start = time.time()

    try:
        result = subprocess.run(
            cmd,
            input=input_data.encode("utf-8"),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=time_limit_sec,
        )
    except subprocess.TimeoutExpired:
        return {
            "verdict": "TLE",
            "output": "Time Limit Exceeded",
            "runtime_sec": time_limit_sec,
        }

    runtime = time.time() - start

    if result.returncode != 0:
        stderr_text = result.stderr.decode("utf-8", errors="replace")[:2000]
        return {
            "verdict": "RE",
            "output": stderr_text or f"Process exited with status {result.returncode}",
            "runtime_sec": runtime,
        }

    return {
        "verdict": "RAN",
        "output": result.stdout.decode("utf-8", errors="replace"),
        "runtime_sec": runtime,
    }


def normalize(s):
    return "\n".join(line.rstrip() for line in s.rstrip().splitlines())


def judge(source_path, test_cases, language, time_limit_sec=2):
    print(">>> judge() called <<<", flush=True)
    code_dir = os.path.abspath(os.path.dirname(source_path))
    filename = os.path.basename(source_path)

    t0 = time.time()
    container_name, err = start_container(code_dir, language)
    t1 = time.time()
    print(f"[TIMING] start_container: {t1 - t0:.2f}s", flush=True)

    if container_name is None:
        return {
            "verdict": "RE",
            "results": [],
            "failed_on_test": None,
            "message": f"Failed to start sandbox: {err}",
        }

    try:
        t2 = time.time()
        ok, msg = compile_code(container_name, filename, language)
        t3 = time.time()
        print(f"[TIMING] compile_code: {t3 - t2:.2f}s", flush=True)

        if not ok:
            return {
                "verdict": "CE",
                "results": [],
                "failed_on_test": None,
                "message": msg,
            }

        results = []
        overall_verdict = "AC"
        first_failed_test = None
        first_message = ""
        max_runtime_ms = 0

        for i, case in enumerate(test_cases):
            outcome = run_single_test(
                container_name,
                filename,
                case["input"],
                time_limit_sec,
                language,
            )
            runtime_ms = round(outcome.get("runtime_sec", 0) * 1000)
            max_runtime_ms = max(max_runtime_ms, runtime_ms)

            if outcome["verdict"] != "RAN":
                case_verdict = outcome["verdict"]
                case_msg = outcome.get("output", "")[:500]
            else:
                actual = normalize(outcome["output"])
                expected = normalize(case["expected"])
                if actual == expected:
                    case_verdict = "AC"
                    case_msg = ""
                else:
                    case_verdict = "WA"
                    case_msg = f"Expected:\n{expected[:200]}\n\nGot:\n{actual[:200]}"

            if case_verdict != "AC" and overall_verdict == "AC":
                overall_verdict = case_verdict
                first_failed_test = i + 1
                first_message = case_msg

            results.append(
                {
                    "test": i + 1,
                    "verdict": case_verdict,
                    "runtime_ms": runtime_ms,
                    "message": case_msg,
                }
            )

        return {
            "verdict": overall_verdict,
            "results": results,
            "failed_on_test": first_failed_test,
            "runtime_ms": max_runtime_ms,
            "message": first_message,
        }

    finally:
        stop_container(container_name)
        print(f"[TIMING] total: {time.time() - t0:.2f}s", flush=True)


if __name__ == "__main__":
    test_cases = [
        {"input": "2 3\n", "expected": "5\n"},
        {"input": "10 20\n", "expected": "30\n"},
    ]

    result = judge(
        "submissions/1.cpp",
        test_cases,
        "C++",
    )

    print(result)
