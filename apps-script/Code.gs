const CONFIG = {
  SPREADSHEET_ID: 'PUT_SPREADSHEET_ID_HERE',
  SHEET_NAME: 'Commissions',
  DRIVE_FOLDER_ID: 'PUT_DRIVE_FOLDER_ID_HERE',
};

const HEADERS = [
  'Submitted At',
  'Request Type',
  'Name',
  'Email',
  'Phone',
  'Project Title',
  'Size',
  'Finish',
  'Mounting',
  'Quantity',
  'Consultation Date',
  'Consultation Time',
  'Consultation Type',
  'Details',
  'Reference File URL',
];

function doPost(e) {
  try {
    const payload = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    const sheet = getSheet_();
    ensureHeaders_(sheet);

    let fileUrl = '';
    if (payload.file && payload.file.data) {
      const folder = DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID);
      const bytes = Utilities.base64Decode(payload.file.data);
      const blob = Utilities.newBlob(bytes, payload.file.type || 'application/octet-stream', payload.file.name || 'upload');
      const file = folder.createFile(blob);
      fileUrl = file.getUrl();
    }

    const row = [
      new Date(),
      payload.request_type || '',
      payload.name || '',
      payload.email || '',
      payload.phone || '',
      payload.title || '',
      payload.size || '',
      payload.finish || '',
    payload.mount || '',
    payload.quantity || '',
    payload.consultation_date || '',
    payload.consultation || '',
    payload.consultation_type || '',
    payload.details || '',
      fileUrl,
    ];

    sheet.appendRow(row);

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(error) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function getSheet_() {
  const spreadsheet = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  return spreadsheet.getSheetByName(CONFIG.SHEET_NAME) || spreadsheet.insertSheet(CONFIG.SHEET_NAME);
}

function ensureHeaders_(sheet) {
  const range = sheet.getRange(1, 1, 1, HEADERS.length);
  const values = range.getValues()[0];
  const hasHeader = values.some((value) => value);
  if (!hasHeader) {
    range.setValues([HEADERS]);
    sheet.setFrozenRows(1);
  }
}
