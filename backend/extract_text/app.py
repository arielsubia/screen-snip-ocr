import base64
import json

import boto3
from botocore.exceptions import ClientError

textract_client = boto3.client("textract")


def lambda_handler(event, context):
    """Extract text from a base64-encoded image using Amazon Textract."""
    try:
        body = json.loads(event.get("body", "{}"))
        image_base64 = body.get("image")

        if not image_base64:
            return _response(400, {"error": "Missing 'image' field in request body"})

        # Strip data URI prefix if present (e.g., "data:image/png;base64,...")
        if "," in image_base64:
            image_base64 = image_base64.split(",", 1)[1]

        image_bytes = base64.b64decode(image_base64)

        if len(image_bytes) > 5 * 1024 * 1024:
            return _response(400, {"error": "Image exceeds 5MB limit"})

        response = textract_client.detect_document_text(
            Document={"Bytes": image_bytes}
        )

        lines = []
        for block in response.get("Blocks", []):
            if block["BlockType"] == "LINE":
                lines.append(block["Text"])

        extracted_text = "\n".join(lines)

        return _response(200, {"text": extracted_text, "line_count": len(lines)})

    except (ValueError, base64.binascii.Error):
        return _response(400, {"error": "Invalid base64 image data"})
    except ClientError as e:
        error_code = e.response["Error"]["Code"]
        if error_code == "InvalidParameterException":
            return _response(400, {"error": "Image format not supported by Textract"})
        return _response(500, {"error": f"Textract error: {error_code}"})
    except Exception as e:  # noqa: BLE001 - intentional catch-all for Lambda error handling
        return _response(500, {"error": f"Internal server error: {e!s}"})


def _response(status_code, body):
    """Build an API Gateway-compatible response."""
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
        },
        "body": json.dumps(body),
    }
