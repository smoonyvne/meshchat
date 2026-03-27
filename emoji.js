let emojiPanel = null;

window.initEmojiPanel = function() {
  if (emojiPanel) return;
  emojiPanel = document.createElement('div');
  emojiPanel.id = 'emojiPanel';
  emojiPanel.className = 'emoji-panel';
  emojiPanel.style.display = 'none';
  document.body.appendChild(emojiPanel);

  const emojis = ['😀','😂','😍','😎','👍','❤️','🔥','🎉','🙏','🤔','😭','🥳'];
  emojis.forEach(emoji => {
    const span = document.createElement('span');
    span.textContent = emoji;
    span.onclick = () => window.insertEmoji(emoji);
    emojiPanel.appendChild(span);
  });
};

window.toggleEmojiPanel = function() {
  if (!emojiPanel) window.initEmojiPanel();
  emojiPanel.style.display = emojiPanel.style.display === 'none' ? 'flex' : 'none';
};

window.insertEmoji = function(emoji) {
  const input = document.getElementById('messageInput');
  if (input) {
    input.value += emoji;
    input.focus();
  }
};

document.addEventListener('click', (e) => {
  if (emojiPanel && emojiPanel.style.display === 'flex') {
    const btn = document.querySelector('.emoji-btn');
    if (!emojiPanel.contains(e.target) && e.target !== btn) {
      emojiPanel.style.display = 'none';
    }
  }
});