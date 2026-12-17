/** CSV for the Member Admissions Center. Applicant text is never allowed to run as a spreadsheet formula. */
export function admissionsCsv(rows: string[][]): string {
  const cell = (value: string) => {
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n');
}
