import json
import base64
from unittest.mock import patch, MagicMock
import pytest

from backend.extract_text.app import lambda_handler, _response


class TestLambdaHandler:
    """Unit tests for the extract_text Lambda handler."""

    def _make_event(self, body):
        """Helper to create an API Gateway event."""
        return {"body": json.dumps(body)}

    def test_missing_image_field(self):
        """Returns 400 when 'image' field is missing."""
        event = self._make_event({})
        result = lambda_handler(event, None)
        assert result["statusCode"] == 400
        body = json.loads(result["body"])
        assert "Missing 'image' field" in body["error"]

    def test_empty_body(self):
        """Returns 400 when body is empty."""
        event = {"body": "{}"}
        result = lambda_handler(event, None)
        assert result["statusCode"] == 400

    def test_invalid_base64(self):
        """Returns 400 for invalid base64 data."""
        event = self._make_event({"image": "not-valid-base64!!!"})
        result = lambda_handler(event, None)
        assert result["statusCode"] == 400
        body = json.loads(result["body"])
        assert "Invalid base64" in body["error"]

    @patch("backend.extract_text.app.textract_client")
    def test_successful_extraction(self, mock_textract):
        """Returns extracted text on success."""
        mock_textract.detect_document_text.return_value = {
            "Blocks": [
                {"BlockType": "PAGE", "Text": ""},
                {"BlockType": "LINE", "Text": "Hello World"},
                {"BlockType": "LINE", "Text": "Second line"},
                {"BlockType": "WORD", "Text": "Hello"},
            ]
        }

        # Create a small valid base64 image (1x1 PNG)
        image_data = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 100).decode()
        event = self._make_event({"image": image_data})

        result = lambda_handler(event, None)
        assert result["statusCode"] == 200

        body = json.loads(result["body"])
        assert body["text"] == "Hello World\nSecond line"
        assert body["line_count"] == 2

    @patch("backend.extract_text.app.textract_client")
    def test_strips_data_uri_prefix(self, mock_textract):
        """Strips data:image/png;base64, prefix before decoding."""
        mock_textract.detect_document_text.return_value = {
            "Blocks": [
                {"BlockType": "LINE", "Text": "Test"},
            ]
        }

        image_data = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 50).decode()
        image_with_prefix = f"data:image/png;base64,{image_data}"
        event = self._make_event({"image": image_with_prefix})

        result = lambda_handler(event, None)
        assert result["statusCode"] == 200

        body = json.loads(result["body"])
        assert body["text"] == "Test"

    @patch("backend.extract_text.app.textract_client")
    def test_image_too_large(self, mock_textract):
        """Returns 400 when image exceeds 5MB."""
        # Create base64 data that decodes to >5MB
        large_data = base64.b64encode(b"\x00" * (6 * 1024 * 1024)).decode()
        event = self._make_event({"image": large_data})

        result = lambda_handler(event, None)
        assert result["statusCode"] == 400
        body = json.loads(result["body"])
        assert "5MB" in body["error"]

    @patch("backend.extract_text.app.textract_client")
    def test_textract_invalid_parameter(self, mock_textract):
        """Returns 400 when Textract rejects the image format."""
        from botocore.exceptions import ClientError

        mock_textract.detect_document_text.side_effect = ClientError(
            {"Error": {"Code": "InvalidParameterException", "Message": "Bad image"}},
            "DetectDocumentText",
        )

        image_data = base64.b64encode(b"\x00" * 100).decode()
        event = self._make_event({"image": image_data})

        result = lambda_handler(event, None)
        assert result["statusCode"] == 400
        body = json.loads(result["body"])
        assert "not supported" in body["error"]

    def test_response_helper(self):
        """_response builds correct structure with CORS headers."""
        result = _response(200, {"key": "value"})
        assert result["statusCode"] == 200
        assert result["headers"]["Access-Control-Allow-Origin"] == "*"
        assert json.loads(result["body"]) == {"key": "value"}

    @patch("backend.extract_text.app.textract_client")
    def test_no_text_found(self, mock_textract):
        """Returns empty text when no LINE blocks found."""
        mock_textract.detect_document_text.return_value = {
            "Blocks": [
                {"BlockType": "PAGE", "Text": ""},
            ]
        }

        image_data = base64.b64encode(b"\x89PNG" + b"\x00" * 50).decode()
        event = self._make_event({"image": image_data})

        result = lambda_handler(event, None)
        assert result["statusCode"] == 200
        body = json.loads(result["body"])
        assert body["text"] == ""
        assert body["line_count"] == 0
