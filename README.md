# Screen Snip OCR

A serverless application that extracts text from screen captures using AWS managed services. Capture any area of your screen during live classes, meetings, or presentations and instantly get the text content via OCR.

> This project was built during the **Dev Days Workshop** at the AWS offices in Buenos Aires, Argentina in July 2026.

## Architecture

![Architecture Diagram](docs/architecture.png)

## AWS Services Used

| Service | Role |
|---------|------|
| **AWS Lambda** | Runs the backend logic — receives the image, calls Textract, returns extracted text |
| **Amazon API Gateway (HTTP API)** | Exposes a REST endpoint for the frontend to send images |
| **Amazon Textract** | Performs OCR — detects and extracts text from images |
| **Amazon S3** | Hosts the static frontend (HTML, CSS, JS) |
| **Amazon CloudFront** | Serves the frontend over HTTPS (required for screen capture API) |
| **AWS SAM** | Infrastructure as Code — defines and deploys all resources |

## Features

- Capture any area of your screen directly from the browser
- Upload screenshots manually as an alternative
- Extracted text is editable — delete lines, copy to clipboard
- Local history of previous captures stored in the browser
- Zero infrastructure management — fully serverless

## Prerequisites

- [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html)
- [AWS CLI](https://aws.amazon.com/cli/) configured with credentials
- Python 3.12

## Local Development Setup

1. Clone the repository:

```bash
git clone https://github.com/arielsubia/screen-snip-ocr.git
cd screen-snip-ocr
```

2. Create and activate a virtual environment:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

3. Install dependencies:

```powershell
pip install -r requirements-dev.txt
```

4. Run tests:

```powershell
pytest
```

5. Lint the code:

```powershell
ruff check .
```

## Deploy

First time (interactive setup):

```powershell
.\deploy.ps1 -Guided
```

Subsequent deploys:

```powershell
.\deploy.ps1
```

The deploy script will:
1. Build the Lambda function with SAM
2. Deploy the CloudFormation stack
3. Automatically update `frontend/app.js` with the API endpoint

## Frontend Hosting

After deploying the backend, upload the frontend to S3 and serve via CloudFront for HTTPS:

```powershell
aws s3 sync frontend/ s3://your-bucket-name/ --region us-east-1
```

HTTPS is required for the browser's Screen Capture API (`getDisplayMedia`).

## Project Structure

```
├── backend/
│   └── extract_text/
│       ├── app.py              # Lambda handler — Textract integration
│       └── requirements.txt    # Pinned production dependencies
├── frontend/
│   ├── index.html              # Main UI
│   ├── app.js                  # Screen capture, API calls, history
│   └── style.css               # Dark theme styling
├── tests/
│   └── test_handler.py         # Unit tests for Lambda handler
├── docs/
│   └── architecture.png        # Architecture diagram
├── template.yaml               # SAM template — infrastructure definition
├── samconfig.toml              # SAM deploy configuration
├── requirements-dev.txt        # Development dependencies (pytest, ruff)
└── deploy.ps1                  # One-command deploy script
```

## Cost

For personal use, this application runs within or near the AWS Free Tier:

| Service | Free Tier |
|---------|-----------|
| Lambda | 1M requests/month |
| API Gateway | 1M requests/month (first 12 months) |
| S3 | 5 GB storage |
| CloudFront | 1 TB transfer/month |
| Textract | ~$1.50 per 1,000 pages |

Typical cost for moderate use (10-50 captures/day): **$1-3/month**.

## CI/CD

Every push triggers a GitHub Actions pipeline (`.github/workflows/ci.yml`):

1. **Lint** — code quality check with `ruff`
2. **Test** — unit tests with `pytest`
3. **Build** — `sam build` + `sam validate`
4. **Deploy** — automatic deploy to production (only on push to `main`)

## Known Issues & Improvements

For a list of known issues and planned improvements, see the [open issues](https://github.com/arielsubia/screen-snip-ocr/issues).

## Roadmap

This project started as an idea during the Dev Days Workshop and became a functional prototype in just a few hours. The next phase focuses on making it production-ready and professionally relevant:

- CI/CD pipeline with GitHub Actions (build, test, deploy to staging/prod)
- Multi-environment setup (staging and production stacks)
- Automated testing (unit tests with mocked Textract, integration tests against staging)
- Infrastructure validation (`sam validate`, `cfn-lint`)
- Frontend improvements and error handling refinements
