import html2pdf from 'html2pdf.js';

/**
 * Exporte une fiche HTML structurée en fichier PDF A4 via html2pdf.js.
 * Clone l'élément dans un conteneur blanc hors écran avec la police Tajawal/Manrope
 * pour préserver le contraste et les ligatures arabes RTL sans chevauchement.
 */
export async function exportElementToPdf(element, filename = 'rosee-fiche.pdf', isRtl = false) {
  if (!element) return false;

  let tempHost = null;
  try {
    tempHost = document.createElement('div');
    tempHost.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
    tempHost.style.position = 'fixed';
    tempHost.style.left = '-10000px';
    tempHost.style.top = '0';
    tempHost.style.width = '760px';
    tempHost.style.padding = '32px';
    tempHost.style.backgroundColor = '#FFFFFF';
    tempHost.style.color = '#1C1415';
    tempHost.style.fontFamily = isRtl ? '"Tajawal", sans-serif' : '"Manrope", sans-serif';
    tempHost.style.lineHeight = '1.65';
    tempHost.style.zIndex = '-1';

    // Clone le contenu imprimable et force des couleurs lisibles sur papier blanc
    const clone = element.cloneNode(true);
    clone.querySelectorAll('[data-pdf-ignore="true"]').forEach((node) => node.remove());
    clone.style.backgroundColor = '#FFFFFF';
    clone.style.color = '#1C1415';
    clone.style.borderColor = '#E2D8D4';
    clone.querySelectorAll('*').forEach((child) => {
      if (child instanceof HTMLElement) {
        child.style.color = '#1C1415';
        child.style.borderColor = '#E5DCD8';
        if (child.dataset.pdfSurface === 'soft') {
          child.style.backgroundColor = '#FAF6F4';
        }
      }
    });

    tempHost.appendChild(clone);
    document.body.appendChild(tempHost);

    // Attend le chargement des polices (notamment Tajawal pour l'arabe)
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    await html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: filename.endsWith('.pdf') ? filename : `${filename}.pdf`,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: '#FFFFFF',
          letterRendering: true,
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      })
      .from(tempHost)
      .save();

    return true;
  } catch (error) {
    console.error('Erreur lors de exportElementToPdf:', error);
    return false;
  } finally {
    if (tempHost && tempHost.parentNode) {
      tempHost.parentNode.removeChild(tempHost);
    }
  }
}
