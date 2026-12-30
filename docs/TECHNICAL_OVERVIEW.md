# UTSAV — Technical overview

## Architecture

Browser (React/Vite) → Express API → Mongoose/MongoDB Atlas. The API validates input, assigns a sequence-based registration ID, generates a cryptographically random token, creates a QR PNG and uploads it to Cloudinary when configured. Nodemailer sends the PNG buffer as an attachment through the configured SMTP provider.

## Registration lifecycle

1. Client submits the four registration fields.
2. Zod validates and normalises the request on the server.
3. The server checks existing email/mobile values.
4. MongoDB unique indexes provide the final concurrency-safe duplicate guard.
5. A MongoDB atomic counter creates the next registration ID.
6. A 256-bit random token is generated and stored.
7. `qrcode` creates a PNG containing the verification URL.
8. Cloudinary stores the PNG and returns a secure URL, if configured.
9. The QR PNG buffer is attached to the Nodemailer confirmation email.
10. The record tracks QR and email status independently.

## Concurrency and reliability

Node.js handles I/O asynchronously. Mongoose uses a connection pool. A MongoDB atomic counter avoids duplicate sequence values; unique indexes prevent duplicate emails, mobiles, IDs, request keys and tokens even when requests race. Rate limiting and a JSON body-size limit reduce accidental or abusive request pressure.

Email failure does not roll back a saved registration. The manual retry endpoint can retry failed records. For higher-volume production operation, a durable queue and worker should take email sending out of the request path.

## Security notes

- Backend secrets are environment variables only.
- QR content uses an unguessable random token rather than personal details.
- The verification page only confirms that a registration exists; it is not proof of identity and is not an attendance/check-in feature.
- Atlas access should be restricted to known IP ranges where possible.
- The registration retrieval endpoint should be protected before public production use because it returns personal data.
- Add HTTPS, authentication for staff endpoints, retention policy, monitoring and abuse controls before real event deployment.
