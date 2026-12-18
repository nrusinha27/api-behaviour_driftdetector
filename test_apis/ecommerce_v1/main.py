from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PriceRequest(BaseModel):
    price: float
    discount: float


@app.get("/products/{product_id}")
def product(product_id: int):
    return {"product_id": product_id, "price": 1000, "discount": 100, "final_price": 900}


@app.post("/products/calculate")
def calculate(request: PriceRequest):
    return {"price": request.price, "discount": request.discount, "final_price": request.price - request.discount}
