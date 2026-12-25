# Job Grid — LLM Fine-Tuning (SFT / LoRA)

The **data preparation**, **PII scrubbing**, and **automated evaluation harness** run natively inside Job Grid (`Backend/src/services/finetune.service.js`):

- `GET /api/ai/finetune/eval` — runs the precision/recall/F1 keyword extraction benchmark.
- `POST /api/ai/finetune/export` — exports owner-scoped saved ATS reports as PII-scrubbed chat JSONL (`{ messages: [system, user, assistant] }`), stripping emails, phone numbers, and URLs.
- `EXPORT_USER_ID=<id> npm run finetune:export` — writes JSONL into gitignored `Backend/data/finetune/`.

## Offline GPU Training
GPU training is intentionally **not** run on the web API host or inside local Node.js. When you have a GPU machine (Colab, Kaggle, or cloud instance):

```bash
pip install torch transformers datasets peft trl bitsandbytes
python Backend/ml/finetune_lora.py --data jobgrid-sft.jsonl --model Qwen/Qwen2.5-1.5B-Instruct --output ./out-jobgrid-lora
```
