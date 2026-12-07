import re

KEYWORDS = {
    "and", "as", "assert", "break", "class", "continue", "def", "del", "elif",
    "else", "except", "False", "finally", "for", "from", "global", "if",
    "import", "in", "is", "lambda", "None", "nonlocal", "not", "or", "pass",
    "raise", "return", "True", "try", "while", "with", "yield", "print", "input",
    "len", "range", "int", "float", "str", "list", "dict", "set", "map",
    "using", "namespace", "std", "include", "void", "main", "cout", "cin",
    "endl", "vector", "string", "long", "double", "bool", "true", "false",
    "public", "private", "protected", "static", "String", "System", "out",
    "println", "new", "Scanner", "BufferedReader",
}


def tokenize_normalized(code: str) -> list[str]:
    """Strip comments/literals and normalize non-keyword identifiers to VAR."""
    code = re.sub(r"//.*?$|#.*?$|/\*.*?\*/", "", code, flags=re.MULTILINE | re.DOTALL)
    code = re.sub(r'"[^"\n]*"|\'[^\'\n]*\'', "STR", code)
    tokens = re.findall(r"[A-Za-z_]\w*|\d+|==|!=|<=|>=|&&|\|\||[^\s\w]", code)

    normalized: list[str] = []
    for tok in tokens:
        if tok.isdigit():
            normalized.append("NUM")
        elif tok in {"STR", "NUM"} or tok in KEYWORDS:
            normalized.append(tok)
        elif re.match(r"^[A-Za-z_]\w*$", tok):
            normalized.append("VAR")
        else:
            normalized.append(tok)
    return normalized


def kgrams(tokens: list[str], k: int = 5) -> set[tuple[str, ...]]:
    """Build a set of k-token shingles from normalized tokens."""
    if len(tokens) < k:
        return {tuple(tokens)} if tokens else set()
    return {tuple(tokens[i : i + k]) for i in range(len(tokens) - k + 1)}


def similarity_score(code_a: str, code_b: str, k: int = 5) -> float:
    """Return Jaccard similarity percentage (0-100) between two source strings."""
    grams_a = kgrams(tokenize_normalized(code_a), k)
    grams_b = kgrams(tokenize_normalized(code_b), k)
    if not grams_a or not grams_b:
        return 0.0
    union = grams_a | grams_b
    return round((len(grams_a & grams_b) / len(union)) * 100, 2)
