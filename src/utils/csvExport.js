/**
 * Utilitaire d'export CSV encodé en UTF-8 avec BOM (\uFEFF)
 * afin de garantir l'affichage correct des accents français et des caractères arabes dans Excel.
 */
export function exportToCsv(filename, columns, rows) {
  try {
    const escapeCell = (value) => {
      if (value === null || value === undefined) return '""';
      const str = String(value).replace(/\r?\n|\r/g, ' ').replace(/"/g, '""');
      return `"${str}"`;
    };

    const headerLine = columns.map((col) => escapeCell(col.label)).join(';');
    const dataLines = rows.map((row) =>
      columns
        .map((col) => {
          const rawValue = typeof col.exportValue === 'function' ? col.exportValue(row) : row[col.key];
          return escapeCell(rawValue);
        })
        .join(';')
    );

    const csvContent = '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return true;
  } catch (error) {
    console.error('Erreur lors de exportToCsv:', error);
    return false;
  }
}
