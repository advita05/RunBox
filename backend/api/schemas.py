from pydantic import BaseModel, EmailStr

class SubmissionRequest(BaseModel):
    problem_name: str
    language: str
    code: str

class RegisterRequest(BaseModel):
    name: str
    email: EmailStr
    username: str
    country: str
    password: str

class LoginRequest(BaseModel):
    username: str
    password: str

class HintRequest(BaseModel):
    language: str
    code: str
    verdict: str | None = None
    error_message: str | None = None
    previous_hints: list[str] = []

class TestCasePayload(BaseModel):
    input: str
    expected: str

class ProblemUpsertRequest(BaseModel):
    id: str
    title: str
    difficulty: str
    statement: str
    sample_input: str
    sample_output: str
    test_cases: list[TestCasePayload]

class UserRoleUpdateRequest(BaseModel):
    is_admin: bool