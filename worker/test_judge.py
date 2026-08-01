from judge import judge

lang = input("Language (Python/C++/Java): ")

if lang == "Python":
    file = "submissions/test.py"
elif lang == "C++":
    file = "submissions/test.cpp"
elif lang == "Java":
    file = "submissions/Main.java"
else:
    print("Invalid language")
    exit()

test_cases = [
    {"input": "2 3\n", "expected": "5\n"},
    {"input": "10 20\n", "expected": "30\n"},
]

