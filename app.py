import os
import json
from typing import Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from openai import OpenAI, OpenAIError

app = FastAPI(title="Municipal Grievance Classifier")

client = OpenAI(
    base_url=os.getenv("OPENAI_API_BASE"),
    api_key=os.getenv("OPENAI_API_KEY") or "dummy"
)

class ClassifyRequest(BaseModel):
    description: str = Field(..., min_length=1, description="Grievance description")
    location: Optional[str] = Field(None, description="Optional location")

class ClassifyResponse(BaseModel):
    department: str
    severity: str
    concise_summary: str
    bengali_summary: str

SYSTEM_PROMPT = """You are a municipal grievance classifier.
Classify the grievance and return ONLY strict JSON with these keys:
department, severity, concise_summary, bengali_summary

department: one of Water, Electricity, Roads, Sanitation, Parks, Waste Management, Traffic, Other
severity: Low, Medium, High, Critical
concise_summary: short English summary <= 25 words
bengali_summary: same summary translated to Bengali

Do not add extra fields or text.
"""

@app.post("/api/classify", response_model=ClassifyResponse)
def classify(req: ClassifyRequest):
    if not req.description or not req.description.strip():
        raise HTTPException(status_code=400, detail="description must be non-empty")

    user_content = f"Description: {req.description.strip()}\nLocation: {req.location or 'N/A'}"

    try:
        completion = client.chat.completions.create(
            model="auto",
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_content}
            ],
            response_format={"type": "json_object"},
            temperature=0
        )
        content = completion.choices[0].message.content
        if not content:
            raise HTTPException(status_code=502, detail="Empty response from model")

        data = json.loads(content)

        # Validate required keys
        for field in ClassifyResponse.model_fields:
            if field not in data:
                raise HTTPException(status_code=502, detail=f"Missing field {field} in model response")

        return ClassifyResponse(**data)

    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Model returned invalid JSON")
    except OpenAIError as e:
        raise HTTPException(status_code=502, detail=f"OpenAI error: {str(e)}")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")

@app.get("/health")
def health():
    return {"status": "ok"}
