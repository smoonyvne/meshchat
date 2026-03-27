import './sounds.js';
import './emoji.js';
import './chat.js';
import './groups.js';
import './friends.js';
import { getUser, saveUser } from './s3-client.js';

// Глобальные переменные для текущей вкладки
window.currentTab = 'friends';

// Функция обновления бейджа заявок
window.updateRequestsBadge = async function() {
  const groupInvites = window.getGroupInvites();
  const total = (window.friendRequests?.length || 0) + (groupInvites?.length || 0);
  const badge = document.getElementById("requestsBadge");
  if (total > 0) {
    badge.style.display = "inline-block";
    badge.innerText = total;
  } else {
    badge.style.display = "none";
  }
};

// Обработчик переключения вкладок
window.switchTab = function(tab) {
  window.currentTab = tab;
  document.querySelectorAll('.tab').forEach((t, i) => {
    if ((tab === 'friends' && i === 0) || (tab === 'requests' && i === 1) || (tab === 'groups' && i === 2)) {
      t.classList.add('active');
    } else {
      t.classList.remove('active');
    }
  });
  if (tab === 'groups') {
    if (window.renderGroupsList) window.renderGroupsList();
  } else if (tab === 'requests') {
    if (window.renderRequestsList) window.renderRequestsList(window.getGroupInvites ? window.getGroupInvites() : []);
  } else {
    if (window.renderFriendsList) window.renderFriendsList();
  }
};

// Инициализация
(async function init() {
  const loaded = await window.loadCurrentUser();
  if (!loaded) return;
  
  await window.loadFriends();
  await window.loadUnreadCounts();
  await window.loadFriendRequests();
  if (window.loadAllUsers) window.loadAllUsers();
  if (window.setCurrentUserForGroups) window.setCurrentUserForGroups(window.currentUser);
  if (window.initEmojiPanel) window.initEmojiPanel();

  // Запускаем глобальную подписку на входящие сообщения
  if (window.subscribeToIncomingMessages) window.subscribeToIncomingMessages();

  // Установка обработчиков на элементы интерфейса
  const profileBtn = document.getElementById("myProfileBtn");
  if (profileBtn) {
    profileBtn.addEventListener("click", () => {
      window.openProfileModal(window.currentUser.id, window.currentUser.username, window.currentUser.phone);
    });
  }
  
  // Первоначальное отображение списка друзей
  if (window.renderFriendsList) window.renderFriendsList();
  // Обновить бейдж заявок
  window.updateRequestsBadge();
  
  // Обновление статуса онлайн каждую минуту (через S3)
  setInterval(async () => {
    if (window.currentUser) {
      try {
        const user = await getUser(window.currentUser.id);
        if (user) {
          user.lastSeen = Date.now();
          await saveUser(window.currentUser.id, user);
        }
      } catch (error) {
        console.error("Ошибка обновления статуса:", error);
      }
    }
  }, 60000);
})();

// Экспорт функций в глобальную область для вызова из HTML
window.globalSearch = window.globalSearch;
window.sendFriendRequest = window.sendFriendRequest;
window.acceptFriendRequest = window.acceptFriendRequest;
window.rejectFriendRequest = window.rejectFriendRequest;
window.removeFriend = window.removeFriend;
window.startChat = window.startChat;
window.closeCurrentChat = window.closeCurrentChat;
window.sendMessage = window.sendMessage;
window.handleKeyPress = window.handleKeyPress;
window.toggleEmojiPanel = window.toggleEmojiPanel;
window.insertEmoji = window.insertEmoji;
window.openProfileModal = window.openProfileModal;
window.closeProfileModal = window.closeProfileModal;
window.logout = async function() {
  try {
    // Обновляем статус офлайн через S3
    const user = await getUser(window.currentUser.id);
    if (user) {
      user.online = false;
      user.lastSeen = Date.now();
      await saveUser(window.currentUser.id, user);
    }
  } catch (error) {
    console.error("Ошибка при выходе:", error);
  }
  localStorage.removeItem("user");
  window.location.href = "index.html";
};

// Групповые функции (если они определены)
if (window.openGroupChat) window.openGroupChat = window.openGroupChat;
if (window.sendGroupMessage) window.sendGroupMessage = window.sendGroupMessage;
if (window.closeGroupChat) window.closeGroupChat = window.closeGroupChat;
if (window.handleGroupKeyPress) window.handleGroupKeyPress = window.handleGroupKeyPress;
if (window.createGroup) window.createGroup = window.createGroup;
if (window.openCreateGroupModal) window.openCreateGroupModal = window.openCreateGroupModal;
if (window.closeCreateGroupModal) window.closeCreateGroupModal = window.closeCreateGroupModal;
if (window.openGroupProfile) window.openGroupProfile = window.openGroupProfile;
if (window.addFriendFromGroup) window.addFriendFromGroup = window.addFriendFromGroup;
if (window.sendGroupInvite) window.sendGroupInvite = window.sendGroupInvite;
if (window.leaveGroup) window.leaveGroup = window.leaveGroup;
if (window.deleteGroup) window.deleteGroup = window.deleteGroup;
if (window.acceptGroupInvite) window.acceptGroupInvite = window.acceptGroupInvite;
if (window.rejectGroupInvite) window.rejectGroupInvite = window.rejectGroupInvite;