// chat.js — адаптированный для Timeweb Cloud
import { 
    generateId, getUser, saveUser, getAllUsers, getUserByUsername,
    getFriends, addFriend, removeFriend, getFriendRequests, addFriendRequest, removeFriendRequest,
    saveMessage, getMessagesByChatId, getUnreadMessagesCount, markMessagesAsRead,
    getGroups, saveGroup, getGroup
} from './s3-client.js';
import { playNotification } from './sounds.js';
import { updateUnreadBadge, initBadgeStyles } from './notificationBadge.js';

// Глобальные переменные
window.currentUser = null;
window.currentChatUser = null;
window.friends = [];
window.friendRequests = [];
window.allUsers = [];
window.messagesInterval = null;
window.unreadCounts = {};

// ========== Вспомогательные функции ==========
window.escapeHtml = function(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
};

window.getAvatar = function(name) {
    return name ? name.charAt(0).toUpperCase() : '?';
};

window.formatMessageDate = function(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const msgDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const time = date.toLocaleTimeString([], { hour: '2-digit', minute:'2-digit' });
    if (msgDate.getTime() === today.getTime()) {
        return { full: `Сегодня, ${time}`, dateGroup: 'Сегодня', timeOnly: time };
    } else if (msgDate.getTime() === yesterday.getTime()) {
        return { full: `Вчера, ${time}`, dateGroup: 'Вчера', timeOnly: time };
    } else {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return { full: `${day}.${month}.${year}, ${time}`, dateGroup: `${day}.${month}.${year}`, timeOnly: time };
    }
};

function getChatId(user1Id, user2Id) {
    return [user1Id, user2Id].sort().join('_');
}

// ========== Загрузка данных ==========
window.loadCurrentUser = async function() {
    const userStr = localStorage.getItem("user");
    if (!userStr) {
        window.location.href = "index.html";
        return false;
    }
    window.currentUser = JSON.parse(userStr);
    document.getElementById("sidebarUserName").innerText = window.currentUser.username;
    document.getElementById("sidebarAvatar").innerText = window.currentUser.username.charAt(0).toUpperCase();
    return true;
};

window.loadFriends = async function() {
    if (!window.currentUser) return;
    const friendIds = await getFriends(window.currentUser.id);
    window.friends = [];
    for (const friend of friendIds) {
        const friendData = await getUser(friend.id);
        if (friendData) {
            window.friends.push({
                id: friend.id,
                ...friendData,
                lastMessage: friend.lastMessage || "",
                lastMessageTime: friend.lastMessageTime || 0
            });
        }
    }
    window.friends.sort((a, b) => (b.lastMessageTime || 0) - (a.lastMessageTime || 0));
};

window.loadFriendRequests = async function() {
    if (!window.currentUser) return;
    const requests = await getFriendRequests(window.currentUser.id);
    window.friendRequests = requests.map(r => ({ ...r, type: 'friend' }));
};

window.loadAllUsers = async function() {
    if (!window.currentUser) return;
    const users = await getAllUsers();
    window.allUsers = users.filter(u => u.id !== window.currentUser.id);
    window.allUsers.forEach(user => {
        user.isFriend = window.friends.some(f => f.id === user.id);
        user.hasRequestSent = window.friendRequests.some(r => r.id === user.id);
    });
};

// ========== Загрузка счётчиков непрочитанных ==========
window.loadUnreadCounts = async function() {
    if (!window.currentUser) return;
    window.unreadCounts = {};
    for (const friend of window.friends) {
        const count = await getUnreadMessagesCount(window.currentUser.id, friend.id);
        if (count > 0) {
            window.unreadCounts[friend.id] = count;
        }
    }
    if (window.currentTab === 'friends' && window.renderFriendsList) {
        window.renderFriendsList();
    }
};

// ========== Функция для проверки новых сообщений (polling) ==========
let lastCheckTime = 0;

async function checkNewMessages() {
    if (!window.currentChatUser) return;
    
    const chatId = getChatId(window.currentUser.id, window.currentChatUser.id);
    const messages = await getMessagesByChatId(chatId);
    
    // Находим новые сообщения (после lastCheckTime)
    const newMessages = messages.filter(m => m.timestamp > lastCheckTime);
    if (newMessages.length > 0) {
        window.displayMessages(messages);
        lastCheckTime = Date.now();
        
        // Помечаем сообщения как прочитанные
        const unreadMessages = messages.filter(m => m.receiverId === window.currentUser.id && !m.read);
        if (unreadMessages.length > 0) {
            await markMessagesAsRead(window.currentUser.id, window.currentChatUser.id);
            
            // Обновляем счётчик
            window.unreadCounts[window.currentChatUser.id] = 0;
            if (window.currentTab === 'friends') {
                window.renderFriendsList();
            }
        }
    }
}

window.startMessagePolling = function() {
    if (window.messagesInterval) clearInterval(window.messagesInterval);
    lastCheckTime = Date.now();
    window.messagesInterval = setInterval(checkNewMessages, 2000);
};

// ========== Рендер списка друзей ==========
window.renderFriendsList = function() {
    const contactsList = document.getElementById("contactsList");
    if (!contactsList) return;
    if (window.friends.length === 0) {
        contactsList.innerHTML = '<div class="empty-state">👥 У вас пока нет друзей. Найдите пользователей через поиск выше!</div>';
        return;
    }
    
    contactsList.innerHTML = window.friends.map(user => {
        const unreadCount = window.unreadCounts[user.id] || 0;
        const isUnread = unreadCount > 0;
        
        return `
            <div class="contact-item" data-user-id="${user.id}">
                <div class="contact-avatar" onclick="event.stopPropagation(); window.openProfileModal('${user.id}', '${window.escapeHtml(user.username)}', '${window.escapeHtml(user.phone || '')}')">
                    ${window.escapeHtml(user.username.charAt(0).toUpperCase())}
                </div>
                <div class="contact-info" onclick="window.startChat('${user.id}', '${window.escapeHtml(user.username)}')">
                    <div class="contact-name-wrapper">
                        <span class="contact-name ${isUnread ? 'unread-name' : ''}">${window.escapeHtml(user.username)}</span>
                        ${unreadCount > 0 ? `<span class="unread-badge" data-count="${unreadCount}">${unreadCount > 99 ? '99+' : unreadCount}</span>` : ''}
                    </div>
                    <div class="contact-last-message ${isUnread ? 'unread-message' : ''}">${user.lastMessage ? window.escapeHtml(user.lastMessage) : 'Нажмите для чата'}</div>
                    <div class="contact-status">${user.online ? '🟢 Онлайн' : '⚫ Офлайн'}</div>
                </div>
            </div>
        `;
    }).join('');
    
    // Стили для бейджей
    setTimeout(() => {
        document.querySelectorAll('.unread-badge').forEach(badge => {
            const count = parseInt(badge.getAttribute('data-count'), 10);
            if (isNaN(count)) return;
            
            const size = Math.min(16 + Math.floor(count / 2), 28);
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
                min-width: ${size}px;
                height: ${size}px;
                line-height: ${size - 4}px;
                text-align: center;
                font-weight: bold;
                animation: pulseHeart 0.8s ease-in-out infinite;
                box-shadow: 0 0 4px rgba(0,0,0,0.2);
                margin-left: auto;
                flex-shrink: 0;
            `;
        });
    }, 0);
};

// ========== Рендер заявок ==========
window.renderRequestsList = function(groupInvites = []) {
    const contactsList = document.getElementById("contactsList");
    if (!contactsList) return;
    const allRequests = [...window.friendRequests, ...groupInvites];
    if (allRequests.length === 0) {
        contactsList.innerHTML = '<div class="empty-state">📭 Нет входящих заявок</div>';
        return;
    }
    contactsList.innerHTML = allRequests.map(request => {
        if (request.type === 'friend') {
            return `
                <div class="contact-item friend-request">
                    <div class="contact-avatar">${window.escapeHtml(request.username.charAt(0).toUpperCase())}</div>
                    <div class="contact-info">
                        <div class="contact-name">${window.escapeHtml(request.username)}</div>
                        <div class="contact-last-message">${window.escapeHtml(request.phone || 'Нет номера')}</div>
                        <div class="contact-status">📨 Хочет добавить вас в друзья</div>
                    </div>
                    <div class="request-buttons">
                        <button class="accept-btn" onclick="window.acceptFriendRequest('${request.id}', '${window.escapeHtml(request.username)}')">✅</button>
                        <button class="reject-btn" onclick="window.rejectFriendRequest('${request.id}')">❌</button>
                    </div>
                </div>
            `;
        } else {
            return `
                <div class="contact-item group-invite" style="background: #fff3e0; border-left: 3px solid #ff9800;">
                    <div class="contact-avatar" style="background: linear-gradient(135deg, #ff9800 0%, #ff5722 100%);">👥</div>
                    <div class="contact-info">
                        <div class="contact-name">${window.escapeHtml(request.groupName)}</div>
                        <div class="contact-last-message">Приглашение от ${window.escapeHtml(request.invitedByName)}</div>
                        <div class="contact-status">🎉 Приглашение в группу</div>
                    </div>
                    <div class="request-buttons">
                        <button class="accept-btn" onclick="window.acceptGroupInvite('${request.id}', '${request.groupId}')">✅</button>
                        <button class="reject-btn" onclick="window.rejectGroupInvite('${request.id}')">❌</button>
                    </div>
                </div>
            `;
        }
    }).join('');
};

// ========== Глобальный поиск ==========
window.globalSearch = function() {
    const searchText = document.getElementById("globalSearchInput").value.toLowerCase().trim();
    const resultsDiv = document.getElementById("searchResults");
    if (!searchText) {
        resultsDiv.style.display = "none";
        resultsDiv.innerHTML = "";
        return;
    }
    const filtered = window.allUsers.filter(user => 
        user.username.toLowerCase().includes(searchText) || 
        (user.phone && user.phone.includes(searchText))
    );
    if (filtered.length === 0) {
        resultsDiv.style.display = "block";
        resultsDiv.innerHTML = '<div class="search-result-item">Пользователи не найдены</div>';
        return;
    }
    resultsDiv.style.display = "block";
    resultsDiv.innerHTML = filtered.map(user => `
        <div class="search-result-item">
            <div class="search-result-avatar">${window.escapeHtml(user.username.charAt(0).toUpperCase())}</div>
            <div class="search-result-info">
                <div class="search-result-name">${window.escapeHtml(user.username)}</div>
                <div class="search-result-phone">${window.escapeHtml(user.phone || 'Нет номера')}</div>
            </div>
            <div>
                ${!user.isFriend && !user.hasRequestSent ? 
                    `<button class="add-friend-btn" onclick="window.sendFriendRequest('${user.id}', '${window.escapeHtml(user.username)}')">➕ Друзья</button>` : 
                    user.hasRequestSent ? '<span style="font-size: 12px; color: #999;">⏳ Заявка отправлена</span>' : 
                    '<span style="font-size: 12px; color: #25d366;">✓ В друзьях</span>'}
            </div>
        </div>
    `).join('');
};

// ========== Управление друзьями ==========
window.sendFriendRequest = async function(userId, userName) {
    try {
        await addFriendRequest(userId, window.currentUser.id, window.currentUser.username);
        alert(`Заявка отправлена пользователю ${userName}`);
        await window.loadFriendRequests();
        if (typeof window.globalSearch === 'function') window.globalSearch();
    } catch (error) {
        console.error("Ошибка отправки заявки:", error);
        alert("Ошибка при отправке заявки");
    }
};

window.acceptFriendRequest = async function(userId, userName) {
    try {
        await addFriend(window.currentUser.id, userId, userName);
        await addFriend(userId, window.currentUser.id, window.currentUser.username);
        await removeFriendRequest(window.currentUser.id, userId);
        alert(`Вы теперь друзья с ${userName}!`);
        await window.loadFriends();
        await window.loadFriendRequests();
        if (typeof window.globalSearch === 'function') window.globalSearch();
    } catch (error) {
        console.error("Ошибка принятия заявки:", error);
        alert("Ошибка при принятии заявки");
    }
};

window.rejectFriendRequest = async function(userId) {
    try {
        await removeFriendRequest(window.currentUser.id, userId);
        alert("Заявка отклонена");
        await window.loadFriendRequests();
        if (typeof window.globalSearch === 'function') window.globalSearch();
    } catch (error) {
        console.error("Ошибка отклонения заявки:", error);
        alert("Ошибка при отклонении заявки");
    }
};

window.removeFriend = async function(userId, userName) {
    try {
        await removeFriend(window.currentUser.id, userId);
        await removeFriend(userId, window.currentUser.id);
        alert(`Пользователь ${userName} удалён из друзей`);
        await window.loadFriends();
        if (window.currentChatUser && window.currentChatUser.id === userId) {
            window.closeCurrentChat();
        }
    } catch (error) {
        console.error("Ошибка удаления друга:", error);
        alert("Не удалось удалить друга");
    }
};

// ========== Профиль ==========
window.openProfileModal = async function(userId, username, phone) {
    const modal = document.getElementById("profileModal");
    const profileContent = document.getElementById("profileContent");
    if (!modal || !profileContent) return;
    if (userId === window.currentUser.id) {
        profileContent.innerHTML = `
            <h3>Мой профиль</h3>
            <p><strong>Логин:</strong> ${window.escapeHtml(window.currentUser.username)}</p>
            <p><strong>Телефон:</strong> ${window.escapeHtml(window.currentUser.phone || 'не указан')}</p>
        `;
    } else {
        profileContent.innerHTML = `
            <h3>${window.escapeHtml(username)}</h3>
            <p><strong>Логин:</strong> ${window.escapeHtml(username)}</p>
            <p><strong>Телефон:</strong> ${window.escapeHtml(phone || 'не указан')}</p>
            <hr>
            <button id="removeFriendBtn" style="background:#f44336; width:100%;">Удалить из друзей</button>
        `;
        document.getElementById("removeFriendBtn").onclick = () => {
            if (confirm(`Удалить ${username} из друзей?`)) {
                window.removeFriend(userId, username);
                modal.style.display = "none";
            }
        };
    }
    modal.style.display = "flex";
};

window.closeProfileModal = function() {
    const modal = document.getElementById("profileModal");
    if (modal) modal.style.display = "none";
};

// ========== Личный чат ==========
window.renderChatArea = function() {
    const chatArea = document.getElementById("chatArea");
    chatArea.innerHTML = `
        <div class="chat-header">
            <div class="chat-header-avatar">${window.escapeHtml(window.currentChatUser.username.charAt(0).toUpperCase())}</div>
            <div class="chat-header-info">
                <div class="chat-header-name">${window.escapeHtml(window.currentChatUser.username)}</div>
                <div class="chat-header-status" id="chatStatus">Друг</div>
            </div>
        </div>
        <div class="messages-area" id="messagesArea">
            <div class="no-chat">Загрузка сообщений...</div>
        </div>
        <div class="input-area">
            <button class="emoji-btn" onclick="window.toggleEmojiPanel()">😀</button>
            <input type="text" id="messageInput" placeholder="Введите сообщение..." onkeypress="window.handleKeyPress(event)">
            <button onclick="window.sendMessage()">📤 Отправить</button>
        </div>
        <div id="emojiPanel" class="emoji-panel" style="display: none;"></div>
    `;
};

window.displayMessages = function(messages) {
    const messagesArea = document.getElementById("messagesArea");
    if (!messagesArea) return;
    if (messages.length === 0) {
        messagesArea.innerHTML = '<div class="no-chat"><p>💬 Нет сообщений</p><p style="font-size: 12px;">Напишите первое сообщение!</p></div>';
        return;
    }
    let lastDateGroup = null;
    let html = '';
    messages.forEach(msg => {
        const dateInfo = window.formatMessageDate(msg.timestamp);
        if (lastDateGroup !== dateInfo.dateGroup) {
            html += `<div class="date-separator">${dateInfo.dateGroup}</div>`;
            lastDateGroup = dateInfo.dateGroup;
        }
        const isSent = msg.senderId === window.currentUser.id;
        const avatar = window.getAvatar(msg.senderName || msg.senderId);
        const senderName = msg.senderName || 'Неизвестный';
        let statusHtml = '';
        if (isSent) {
            if (msg.read) statusHtml = '<span class="status read">✓✓</span>';
            else if (msg.delivered) statusHtml = '<span class="status delivered">✓✓</span>';
            else statusHtml = '<span class="status sent">✓</span>';
        }
        html += `
            <div class="message ${isSent ? 'sent' : 'received'}">
                <div class="message-avatar">${avatar}</div>
                <div class="message-bubble">
                    <div class="message-sender" style="font-size: 12px; font-weight: bold; color: #075e54; margin-bottom: 2px;">${window.escapeHtml(senderName)}</div>
                    <div class="message-text">${window.escapeHtml(msg.text || '')}</div>
                    <div class="message-time">${dateInfo.timeOnly} ${statusHtml}</div>
                </div>
            </div>
        `;
    });
    messagesArea.innerHTML = html;
    messagesArea.scrollTop = messagesArea.scrollHeight;
};

window.sendMessage = async function() {
    const messageInput = document.getElementById("messageInput");
    const text = messageInput.value.trim();
    if (!text || !window.currentChatUser) return;
    
    try {
        const messageId = generateId();
        const chatId = getChatId(window.currentUser.id, window.currentChatUser.id);
        const messageData = {
            id: messageId,
            chatId: chatId,
            senderId: window.currentUser.id,
            senderName: window.currentUser.username,
            receiverId: window.currentChatUser.id,
            text: text,
            type: 'text',
            timestamp: Date.now(),
            read: false,
            delivered: false
        };
        
        await saveMessage(messageId, messageData);
        
        // Обновляем lastMessage у текущего пользователя
        const currentUserData = await getUser(window.currentUser.id);
        currentUserData.lastMessage = text;
        currentUserData.lastMessageTime = Date.now();
        await saveUser(window.currentUser.id, currentUserData);
        
        // Обновляем lastMessage у получателя
        const receiverData = await getUser(window.currentChatUser.id);
        if (receiverData) {
            receiverData.lastMessage = text;
            receiverData.lastMessageTime = Date.now();
            await saveUser(window.currentChatUser.id, receiverData);
        }
        
        messageInput.value = "";
        playNotification(true);
        await window.loadFriends();
        
        if (window.currentTab === 'friends' && window.renderFriendsList) {
            window.renderFriendsList();
        }
    } catch (error) {
        console.error("Ошибка отправки:", error);
        alert("Ошибка отправки сообщения");
    }
};

window.startChat = async function(userId, username) {
    const isFriend = window.friends.some(f => f.id === userId);
    if (!isFriend) {
        alert(`💡 Чтобы писать ${username}, сначала добавьте его в друзья!`);
        return;
    }
    if (window.currentChatUser && window.currentChatUser.id === userId) {
        const messageInput = document.getElementById("messageInput");
        if (messageInput) messageInput.focus();
        return;
    }
    if (window.closeGroupChat) window.closeGroupChat();
    window.currentChatUser = { id: userId, username: username };
    
    // Обнуляем счётчик и обновляем список друзей
    if (window.unreadCounts[userId]) {
        window.unreadCounts[userId] = 0;
        if (window.currentTab === 'friends') {
            window.renderFriendsList();
        }
    }
    
    window.renderChatArea();
    
    // Загружаем сообщения и запускаем polling
    const chatId = getChatId(window.currentUser.id, userId);
    const messages = await getMessagesByChatId(chatId);
    window.displayMessages(messages);
    window.startMessagePolling();
};

window.closeCurrentChat = function() {
    if (window.messagesInterval) {
        clearInterval(window.messagesInterval);
        window.messagesInterval = null;
    }
    window.currentChatUser = null;
    document.getElementById("chatArea").innerHTML = `
        <div class="no-chat">
            <p>💬 Выберите друга или группу для начала чата</p>
            <p style="font-size: 12px; margin-top: 10px;">Только друзья могут писать друг другу</p>
        </div>
    `;
};

window.handleKeyPress = function(event) {
    if (event.key === "Enter") {
        window.sendMessage();
    }
};