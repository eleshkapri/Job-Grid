"""
Job Grid — Offline LoRA/QLoRA Fine-Tuning Script (Reference Implementation)

Consumes the PII-scrubbed chat JSONL exported from:
  POST /api/ai/finetune/export   or   EXPORT_USER_ID=<id> npm run finetune:export

Requires an external GPU environment:
  pip install torch transformers datasets peft trl bitsandbytes
"""

import argparse
import os
from datasets import load_dataset
from transformers import AutoModelForCausalLM, AutoTokenizer, TrainingArguments
from peft import LoraConfig
from trl import SFTTrainer


def main():
    parser = argparse.ArgumentParser(description="Fine-tune a compact LLM on Job Grid ATS SFT JSONL")
    parser.add_argument("--data", required=True, help="Path to PII-scrubbed JSONL dataset")
    parser.add_argument("--model", default="Qwen/Qwen2.5-1.5B-Instruct", help="Base instruction model")
    parser.add_argument("--output", default="./out-jobgrid-lora", help="Output adapter directory")
    parser.add_argument("--epochs", type=int, default=3)
    args = parser.parse_args()

    if not os.path.exists(args.data):
        raise FileNotFoundError(f"Dataset not found: {args.data}")

    dataset = load_dataset("json", data_files=args.data, split="train")
    tokenizer = AutoTokenizer.from_pretrained(args.model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    model = AutoModelForCausalLM.from_pretrained(
        args.model,
        device_map="auto",
        torch_dtype="auto",
    )

    lora_config = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj"],
    )

    training_args = TrainingArguments(
        output_dir=args.output,
        per_device_train_batch_size=2,
        gradient_accumulation_steps=4,
        num_train_epochs=args.epochs,
        learning_rate=2e-4,
        logging_steps=10,
        save_strategy="epoch",
        fp16=True,
        report_to="none",
    )

    def format_chat(example):
        return {"text": tokenizer.apply_chat_template(example["messages"], tokenize=False)}

    formatted = dataset.map(format_chat)
    trainer = SFTTrainer(
        model=model,
        args=training_args,
        train_dataset=formatted,
        peft_config=lora_config,
        dataset_text_field="text",
        max_seq_length=1536,
    )
    trainer.train()
    trainer.model.save_pretrained(args.output)
    tokenizer.save_pretrained(args.output)
    print(f"Saved LoRA adapter to {args.output}")


if __name__ == "__main__":
    main()
