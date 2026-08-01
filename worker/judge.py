
import subprocess
import time
import os
import uuid
print(">>> judge.py loaded <<<", flush=True)
IMAGES = {
    "Python": "runbox-python",
    "C++": "runbox-cpp",
    "Java": "runbox-java",
}


def start_container(code_dir, language):
    """Starts a long-lived container for this submission, mounting code_dir."""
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
        "-v",
        f"{code_dir}:/code",
        "-w",
        "/code",
        image,
        "sleep",
        "300",  # safety net; we stop it explicitly when done
    ]

    result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)

    if result.returncode != 0:
        return None, result.stderr.decode()

    return name, ""


def stop_container(name):
    if not name:
        return
    subprocess.run(
        ["docker", "stop", "-t", "0", name],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def compile_code(container_name, filename, language):
    if language == "Python":
        return True, ""

    if language == "C++":
        inner_cmd = f"g++ -std=c++17 -O2 {filename} -o program"
    elif language == "Java":
        inner_cmd = "javac Main.java"
    else:
        return False, "Unsupported language"

    cmd = ["docker", "exec", container_name, "sh", "-c", inner_cmd]

    result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)

    if result.returncode != 0:
        return False, result.stderr.decode()

    return True, ""


def run_single_test(container_name, filename, input_data, time_limit_sec, language):
    if language == "Python":
        inner_cmd = f"python {filename}"
    elif language == "C++":
        inner_cmd = "./program"
    elif language == "Java":
        inner_cmd = "java Main"
    else:
        return {"verdict": "RE", "output": "Unsupported language", "runtime_sec": 0}

    cmd = ["docker", "exec", "-i", container_name, "sh", "-c", inner_cmd]

    start = time.time()

    try:
        result = subprocess.run(
            cmd,
            input=input_data.encode(),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=time_limit_sec,
        )
    except subprocess.TimeoutExpired:
        return {"verdict": "TLE", "output": "", "runtime_sec": time_limit_sec}

    runtime = time.time() - start

    if result.returncode != 0:
        return {
            "verdict": "RE",
            "output": result.stderr.decode(),
            "runtime_sec": runtime,
        }

    return {"verdict": "RAN", "output": result.stdout.decode(), "runtime_sec": runtime}


def normalize(s):
    return "\n".join(line.rstrip() for line in s.rstrip().split("\n"))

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
            "verdict": "CE",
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

        for i, case in enumerate(test_cases):
            t4 = time.time()
            outcome = run_single_test(
                container_name,
                filename,
                case["input"],
                time_limit_sec,
                language,
            )
            t5 = time.time()
            print(f"[TIMING] test {i}: {t5 - t4:.2f}s", flush=True)

            if outcome["verdict"] != "RAN":
                results.append({"test": i, **outcome})
                return {
                    "verdict": outcome["verdict"],
                    "results": results,
                    "failed_on_test": i,
                }

            actual = normalize(outcome["output"])
            expected = normalize(case["expected"])

            if actual == expected:
                outcome["verdict"] = "AC"
            else:
                outcome["verdict"] = "WA"
                results.append({"test": i, **outcome})
                return {
                    "verdict": "WA",
                    "results": results,
                    "failed_on_test": i,
                }

            results.append({"test": i, **outcome})

        return {
            "verdict": "AC",
            "results": results,
            "failed_on_test": None,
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
