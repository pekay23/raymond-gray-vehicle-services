# Checking Booking Integration

The booking site includes a same-origin API route that forwards requests to the configured platform service. The integration depends on both applications and their environment configuration.

Use a dedicated test environment and test data when checking the flow. Confirm the target URL before submitting anything: a request sent to a production endpoint can create a real record. Review the current booking handler and the platform's validation rules before preparing test requests.

Both applications may use port 3000 by default. If running them together locally, start one on a different port and configure the booking site's target accordingly.
