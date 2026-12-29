import Swal from 'sweetalert2';

/**
 * Lit les variables CSS actives pour harmoniser SweetAlert2 avec l'univers visuel Rosée.
 */
function getThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    background: styles.getPropertyValue('--color-surface-elevated').trim() || '#FFFFFF',
    color: styles.getPropertyValue('--color-text').trim() || '#211819',
    accent: styles.getPropertyValue('--color-accent-strong').trim() || '#6F886E',
    danger: styles.getPropertyValue('--color-danger').trim() || '#B3123F',
    muted: styles.getPropertyValue('--color-text-muted').trim() || '#6E5D5F',
  };
}

/**
 * Fournit les libellés par défaut selon la langue active si aucun texte traduit n'est passé.
 */
function getDefaultLabels() {
  const lang = document.documentElement.lang || 'fr';
  if (lang === 'ar') {
    return { confirm: 'تأكيد', cancel: 'إلغاء', ok: 'حسناً' };
  }
  if (lang === 'en') {
    return { confirm: 'Confirm', cancel: 'Cancel', ok: 'OK' };
  }
  return { confirm: 'Confirmer', cancel: 'Annuler', ok: 'Compris' };
}

/**
 * Ouvre une boîte de dialogue SweetAlert2 demandant une confirmation explicite.
 */
export async function confirmAction({
  title,
  text,
  confirmText,
  cancelText,
  danger = true,
}) {
  try {
    const theme = getThemeColors();
    const defaults = getDefaultLabels();
    const result = await Swal.fire({
      title,
      text,
      icon: danger ? 'warning' : 'question',
      showCancelButton: true,
      confirmButtonText: confirmText || defaults.confirm,
      cancelButtonText: cancelText || defaults.cancel,
      confirmButtonColor: danger ? theme.danger : theme.accent,
      cancelButtonColor: theme.muted,
      background: theme.background,
      color: theme.color,
      reverseButtons: document.documentElement.dir === 'rtl',
    });
    return Boolean(result.isConfirmed);
  } catch (error) {
    console.error('Erreur SweetAlert2 confirmAction:', error);
    return false;
  }
}

/**
 * Affiche un avertissement lorsqu'une suppression est bloquée par une contrainte d'intégrité.
 */
export async function alertDependencyBlocked({ title, text, okText }) {
  try {
    const theme = getThemeColors();
    const defaults = getDefaultLabels();
    await Swal.fire({
      title,
      text,
      icon: 'error',
      confirmButtonText: okText || defaults.ok,
      confirmButtonColor: theme.accent,
      background: theme.background,
      color: theme.color,
    });
  } catch (error) {
    console.error('Erreur SweetAlert2 alertDependencyBlocked:', error);
  }
}
