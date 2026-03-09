# Google Apps Script Intake (Drive + Sheets)

This script receives form submissions from the site, writes them to Google Sheets, and stores uploaded files in Google Drive.

## Setup
1. Create a Google Sheet where responses should land.
2. Create a Google Drive folder to store uploaded files.
3. Open Apps Script: https://script.google.com
4. Create a new project and replace the contents with `apps-script/Code.gs`.
5. Update the `CONFIG` values:
   - `SPREADSHEET_ID`: the ID from your Sheet URL.
   - `DRIVE_FOLDER_ID`: the ID from your Drive folder URL.
   - `SHEET_NAME`: optional; default is `Commissions`.
6. Deploy the script as a Web App:
   - Execute as: **Me**
   - Who has access: **Anyone** (or Anyone with the link)
7. Copy the Web App URL.

## Frontend wiring
In `script.js`, set:
```js
const commissionApi = 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec';
```

Once that URL is set, submissions will post directly to the Apps Script endpoint.

## Notes
- Large uploads may fail if they exceed Apps Script limits. Keep uploads under ~20MB for safety.
- Files are stored in the Drive folder you specify.
- The Sheet is auto-created (if missing) and headers are injected on first submit.
