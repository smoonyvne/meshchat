// notificationBadge.js
// Управляет внешним видом и анимацией кружка непрочитанных сообщений

/**
 * Создаёт или обновляет бейдж для элемента
 * @param {HTMLElement} container - элемент, в который вставляем бейдж
 * @param {number} count - количество непрочитанных
 * @returns {HTMLElement} созданный бейдж
 */
export function updateUnreadBadge(container, count) {
  if (!container) return null;

  // Удаляем старый бейдж, если есть
  const oldBadge = container.querySelector('.unread-badge');
  if (oldBadge) oldBadge.remove();

  if (count === 0) return null;

  // Создаём новый бейдж
  const badge = document.createElement('span');
  badge.className = 'unread-badge';
  badge.textContent = count > 99 ? '99+' : count;

  // Применяем динамические стили в зависимости от количества
  const size = Math.min(16 + Math.floor(count / 2), 28); // размер от 16 до 28px
  const opacity = Math.min(0.6 + (count / 20), 1); // насыщенность от 0.6 до 1
  
  // Цвет от серого (#888) до красного (#f44336)
  let color;
  if (count <= 2) color = '#888';
  else if (count <= 5) color = '#ff9800';
  else if (count <= 10) color = '#ff5722';
  else color = '#f44336';
  
  badge.style.cssText = `
    display: inline-block;
    background: ${color};
    color: white;
    border-radius: 50%;
    padding: 2px 6px;
    font-size: 10px;
    margin-left: 5px;
    min-width: ${size}px;
    height: ${size}px;
    line-height: ${size - 4}px;
    text-align: center;
    font-weight: bold;
    animation: pulseHeart 0.8s ease-in-out infinite;
    box-shadow: 0 0 4px rgba(0,0,0,0.2);
  `;

  container.appendChild(badge);
  return badge;
}

/**
 * Добавляет анимацию пульсации в документ (один раз)
 */
export function initBadgeStyles() {
  if (document.getElementById('badge-animation-style')) return;
  
  const style = document.createElement('style');
  style.id = 'badge-animation-style';
  style.textContent = `
    @keyframes pulseHeart {
      0% {
        transform: scale(0.95);
        opacity: 0.7;
      }
      50% {
        transform: scale(1.15);
        opacity: 1;
      }
      100% {
        transform: scale(0.95);
        opacity: 0.7;
      }
    }
  `;
  document.head.appendChild(style);
}