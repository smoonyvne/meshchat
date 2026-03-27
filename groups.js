// groups.js — адаптированный для Timeweb Cloud
import { 
    generateId, getUser, saveUser, getAllUsers,
    saveObject, readObject, deleteObject, listObjects,
    addFriend, removeFriend, getFriends
} from './s3-client.js';
import { playNotification } from './sounds.js';

// Переменные групп
let currentGroup = null;
let groups = [];
let groupMessagesInterval = null;
let groupInvites = [];
let groupsPollingInterval = null;

// Вспомогательные функции из chat.js (импортируем через window)
const escapeHtml = (text) => window.escapeHtml ? window.escapeHtml(text) : text;
const getAvatar = (name) => window.getAvatar ? window.getAvatar(name) : (name ? name.charAt(0).toUpperCase() : '?');
const formatMessageDate = (timestamp) => window.formatMessageDate ? window.formatMessageDate(timestamp) : { full: '', dateGroup: '', timeOnly: '' };

// Получение текущего пользователя
const getCurrentUser = () => window.currentUser;

// Загрузка групп пользователя
async function loadGroups() {
    const user = getCurrentUser();
    if (!user) return [];
    
    const objects = await listObjects('groups/');
    const userGroups = [];
    
    for (const obj of objects) {
        const group = await readObject(obj.Key);
        if (group && group.members && group.members.some(m => m.id === user.id)) {
            userGroups.push(group);
        }
    }
    
    userGroups.sort((a, b) => (b.lastMessageTime || 0) - (a.lastMessageTime || 0));
    groups = userGroups;
    return groups;
}

// Периодическая проверка обновлений групп
function startGroupsPolling() {
    if (groupsPollingInterval) clearInterval(groupsPollingInterval);
    groupsPollingInterval = setInterval(async () => {
        const newGroups = await loadGroups();
        let changed = false;
        
        // Проверяем изменения
        if (newGroups.length !== groups.length) {
            changed = true;
        } else {
            for (let i = 0; i < newGroups.length; i++) {
                if (newGroups[i].lastMessage !== groups[i]?.lastMessage ||
                    newGroups[i].memberCount !== groups[i]?.memberCount) {
                    changed = true;
                    break;
                }
            }
        }
        
        if (changed) {
            groups = newGroups;
            if (window.currentTab === 'groups' && window.renderGroupsList) {
                window.renderGroupsList();
            }
        }
    }, 3000);
}

// Установка текущего пользователя для групп
window.setCurrentUserForGroups = function(user) {
    if (user) {
        loadGroups().then(() => {
            startGroupsPolling();
            startGroupInvitesPolling();
        });
    }
};

// Периодическая проверка приглашений
function startGroupInvitesPolling() {
    setInterval(async () => {
        const user = getCurrentUser();
        if (!user) return;
        
        const objects = await listObjects('groupInvites/');
        const newInvites = [];
        
        for (const obj of objects) {
            const invite = await readObject(obj.Key);
            if (invite && invite.invitedUserId === user.id && invite.status === 'pending') {
                newInvites.push({ id: obj.Key.split('/').pop().replace('.json', ''), ...invite });
            }
        }
        
        groupInvites = newInvites;
        
        if (window.updateRequestsBadge) window.updateRequestsBadge();
        if (window.currentTab === 'requests' && window.renderRequestsList) {
            window.renderRequestsList(groupInvites);
        }
    }, 3000);
}

window.getGroupInvites = function() {
    return groupInvites;
};

window.renderGroupsList = function() {
    const contactsList = document.getElementById("contactsList");
    if (!contactsList) return;
    
    let html = `
        <div style="padding: 10px; border-bottom: 1px solid #e0e0e0;">
            <button onclick="window.openCreateGroupModal()" style="width: 100%; background: #075e54; color: white; border: none; padding: 10px; border-radius: 20px; cursor: pointer; font-weight: bold;">➕ Создать группу</button>
        </div>
    `;
    
    if (groups.length === 0) {
        html += `<div class="empty-state">👥 У вас нет групп</div>`;
    } else {
        html += groups.map(group => `
            <div class="contact-item" onclick="window.openGroupChat('${group.id}')">
                <div class="contact-avatar" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
                    ${escapeHtml(group.name.charAt(0).toUpperCase())}
                </div>
                <div class="contact-info">
                    <div class="contact-name">${escapeHtml(group.name)}</div>
                    <div class="contact-last-message">${group.lastMessage ? escapeHtml(group.lastMessage) : 'Нажмите для чата'}</div>
                    <div class="contact-status">👥 ${group.memberCount || 0} участников</div>
                </div>
            </div>
        `).join('');
    }
    contactsList.innerHTML = html;
};

// Получение участников группы
async function getGroupMembers(groupId) {
    const group = groups.find(g => g.id === groupId);
    if (!group || !group.members) return [];
    
    const members = [];
    for (const member of group.members) {
        const user = await getUser(member.id);
        if (user) {
            const friends = await getFriends(getCurrentUser().id);
            const isFriend = friends.some(f => f.id === member.id);
            members.push({
                userId: member.id,
                username: user.username,
                phone: user.phone,
                role: member.role,
                isFriend: isFriend
            });
        }
    }
    return members;
}

window.openGroupProfile = async function(groupId, groupName) {
    const modal = document.getElementById("profileModal");
    const profileContent = document.getElementById("profileContent");
    if (!modal || !profileContent) return;
    
    const group = groups.find(g => g.id === groupId);
    const isCreator = group?.createdBy === getCurrentUser().id;
    const userRole = group?.members?.find(m => m.id === getCurrentUser().id)?.role || 'member';
    
    profileContent.innerHTML = `
        <h3>${escapeHtml(groupName)}</h3>
        <p><strong>Описание:</strong> ${escapeHtml(group?.description || 'Нет описания')}</p>
        <p><strong>Ваша роль:</strong> ${userRole === 'admin' ? 'Администратор' : 'Участник'}</p>
        <hr>
        <h4>Участники (${group?.memberCount || 0})</h4>
        <div id="groupMembersList" style="max-height: 300px; overflow-y: auto;"></div>
        <hr>
        ${isCreator ? `<button id="inviteToGroupBtn" style="background: #075e54; width: 100%; margin-top: 10px;">👥 Пригласить друзей</button>
        <div id="inviteList" style="display: none; margin-top: 10px;"></div>` : ''}
        <button id="leaveGroupBtn" style="background: #f44336; width: 100%; margin-top: 10px;">${userRole === 'admin' ? '🗑️ Удалить группу' : '🚪 Выйти из группы'}</button>
    `;
    modal.style.display = "flex";
    
    const members = await getGroupMembers(groupId);
    const membersListDiv = document.getElementById("groupMembersList");
    if (membersListDiv) {
        membersListDiv.innerHTML = members.map(member => `
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; padding: 5px; border-bottom: 1px solid #eee;">
                <div style="display: flex; align-items: center; gap: 10px;">
                    <div style="width: 32px; height: 32px; border-radius: 50%; background: #667eea; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold;">${getAvatar(member.username)}</div>
                    <div>
                        <div><strong>${escapeHtml(member.username)}</strong> ${member.role === 'admin' ? '<span style="color: #075e54; font-size: 11px;">(админ)</span>' : ''}</div>
                        <div style="font-size: 11px; color: #666;">${member.phone || 'нет телефона'}</div>
                    </div>
                </div>
                ${member.userId !== getCurrentUser().id && !member.isFriend ? 
                    `<button onclick="window.addFriendFromGroup('${member.userId}', '${escapeHtml(member.username)}')" style="background: #25d366; border: none; padding: 4px 10px; border-radius: 15px; cursor: pointer; font-size: 11px;">➕ Друзья</button>` : 
                    member.isFriend ? '<span style="font-size: 11px; color: #25d366;">✓ В друзьях</span>' : ''}
            </div>
        `).join('');
    }
    
    if (isCreator) {
        document.getElementById("inviteToGroupBtn").onclick = async () => {
            await showInviteList(groupId);
        };
    }
    
    document.getElementById("leaveGroupBtn").onclick = async () => {
        if (userRole === 'admin') {
            if (confirm(`Удалить группу "${groupName}"? Это действие необратимо.`)) {
                await window.deleteGroup(groupId, groupName);
                modal.style.display = "none";
            }
        } else {
            if (confirm(`Выйти из группы "${groupName}"?`)) {
                await window.leaveGroup(groupId, groupName);
                modal.style.display = "none";
            }
        }
    };
};

window.addFriendFromGroup = async function(userId, userName) {
    try {
        const user = getCurrentUser();
        const friendRequests = await readObject(`friendRequests/${userId}.json`) || [];
        const existing = friendRequests.find(r => r.fromId === user.id);
        
        if (existing) {
            alert(`Заявка уже отправлена`);
            return;
        }
        
        friendRequests.push({
            fromId: user.id,
            fromName: user.username,
            requestDate: Date.now()
        });
        
        await saveObject(`friendRequests/${userId}.json`, friendRequests);
        alert(`Заявка отправлена пользователю ${userName}`);
    } catch (err) {
        console.error("Ошибка отправки заявки:", err);
        alert("Не удалось отправить заявку");
    }
};

async function showInviteList(groupId) {
    const inviteListDiv = document.getElementById("inviteList");
    if (!inviteListDiv) return;
    
    const user = getCurrentUser();
    const friends = await getFriends(user.id);
    const group = groups.find(g => g.id === groupId);
    const memberIds = group?.members?.map(m => m.id) || [];
    
    // Получаем уже отправленные приглашения
    const invitesObj = await readObject(`groupInvites/${groupId}.json`) || { invites: [] };
    const invitedIds = invitesObj.invites.map(i => i.userId);
    
    const availableFriends = friends.filter(f => 
        !memberIds.includes(f.id) && !invitedIds.includes(f.id)
    );
    
    if (availableFriends.length === 0) {
        inviteListDiv.innerHTML = '<p>Нет друзей для приглашения</p>';
        inviteListDiv.style.display = 'block';
        return;
    }
    
    inviteListDiv.innerHTML = `
        <h4>Пригласить друзей</h4>
        ${availableFriends.map(friend => `
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                    <div style="width: 28px; height: 28px; border-radius: 50%; background: #667eea; display: flex; align-items: center; justify-content: center; color: white; font-size: 12px;">${getAvatar(friend.username)}</div>
                    <span>${escapeHtml(friend.username)}</span>
                </div>
                <button onclick="window.sendGroupInvite('${groupId}', '${friend.id}', '${escapeHtml(friend.username)}')" style="background: #25d366; border: none; padding: 4px 12px; border-radius: 15px; cursor: pointer;">➕</button>
            </div>
        `).join('')}
    `;
    inviteListDiv.style.display = 'block';
}

window.sendGroupInvite = async function(groupId, friendId, friendName) {
    try {
        const group = groups.find(g => g.id === groupId);
        if (!group) return;
        
        // Сохраняем приглашение
        const invitesPath = `groupInvites/${friendId}.json`;
        let userInvites = await readObject(invitesPath) || [];
        
        const existing = userInvites.find(i => i.groupId === groupId);
        if (existing) {
            alert(`Заявка для ${friendName} уже отправлена`);
            return;
        }
        
        userInvites.push({
            groupId: groupId,
            groupName: group.name,
            invitedBy: getCurrentUser().id,
            invitedByName: getCurrentUser().username,
            status: "pending",
            createdAt: Date.now()
        });
        
        await saveObject(invitesPath, userInvites);
        alert(`Приглашение отправлено ${friendName}`);
        document.getElementById("inviteList").style.display = 'none';
    } catch (err) {
        console.error("Ошибка отправки приглашения:", err);
        alert("Не удалось отправить приглашение");
    }
};

window.leaveGroup = async function(groupId, groupName) {
    try {
        const user = getCurrentUser();
        const group = groups.find(g => g.id === groupId);
        if (!group) return;
        
        // Удаляем участника
        group.members = group.members.filter(m => m.id !== user.id);
        group.memberCount = group.members.length;
        
        await saveObject(`groups/${groupId}.json`, group);
        
        if (group.memberCount === 0) {
            await deleteObject(`groups/${groupId}.json`);
            alert(`Группа "${groupName}" удалена (не осталось участников)`);
        } else {
            alert(`Вы вышли из группы "${groupName}"`);
        }
        
        await loadGroups();
        
        if (currentGroup && currentGroup.id === groupId) {
            window.closeGroupChat();
            document.getElementById("chatArea").innerHTML = `<div class="no-chat"><p>💬 Вы вышли из группы</p></div>`;
        }
    } catch (err) {
        console.error("Ошибка выхода из группы:", err);
        alert("Не удалось выйти из группы");
    }
};

window.deleteGroup = async function(groupId, groupName) {
    try {
        // Удаляем все сообщения группы
        const messages = await listObjects(`groupMessages/${groupId}/`);
        for (const msg of messages) {
            await deleteObject(msg.Key);
        }
        
        // Удаляем саму группу
        await deleteObject(`groups/${groupId}.json`);
        
        alert(`Группа "${groupName}" удалена`);
        await loadGroups();
        
        if (currentGroup && currentGroup.id === groupId) {
            window.closeGroupChat();
            document.getElementById("chatArea").innerHTML = `<div class="no-chat"><p>💬 Группа удалена</p></div>`;
        }
    } catch (err) {
        console.error("Ошибка удаления группы:", err);
        alert("Не удалось удалить группу");
    }
};

window.openGroupChat = async function(groupId) {
    const group = groups.find(g => g.id === groupId);
    if (!group) return;
    
    if (currentGroup && currentGroup.id === groupId) {
        const messageInput = document.getElementById("messageInput");
        if (messageInput) messageInput.focus();
        return;
    }
    
    currentGroup = group;
    if (window.closeCurrentChat) window.closeCurrentChat();
    renderGroupChatArea();
    startGroupMessagesPolling();
};

function renderGroupChatArea() {
    const chatArea = document.getElementById("chatArea");
    chatArea.innerHTML = `
        <div class="chat-header">
            <div class="chat-header-avatar" style="cursor: pointer;" onclick="window.openGroupProfile('${currentGroup.id}', '${escapeHtml(currentGroup.name)}')">
                ${escapeHtml(currentGroup.name.charAt(0).toUpperCase())}
            </div>
            <div class="chat-header-info">
                <div class="chat-header-name">${escapeHtml(currentGroup.name)}</div>
                <div class="chat-header-status" id="chatStatus">Группа • ${currentGroup.memberCount || 0} участников</div>
            </div>
            <button class="group-settings-btn" onclick="window.openGroupProfile('${currentGroup.id}', '${escapeHtml(currentGroup.name)}')">👥</button>
        </div>
        <div class="messages-area" id="messagesArea">
            <div class="no-chat">Загрузка сообщений...</div>
        </div>
        <div class="input-area">
            <button class="emoji-btn" onclick="window.toggleEmojiPanel()">😀</button>
            <input type="text" id="messageInput" placeholder="Введите сообщение..." onkeypress="window.handleGroupKeyPress(event)">
            <button onclick="window.sendGroupMessage()">📤 Отправить</button>
        </div>
        <div id="emojiPanel" class="emoji-panel" style="display: none;"></div>
    `;
    document.getElementById("messageInput").focus();
}

let groupMessagesPolling = null;
let lastMessageTimestamp = 0;

function startGroupMessagesPolling() {
    if (groupMessagesPolling) clearInterval(groupMessagesPolling);
    lastMessageTimestamp = Date.now();
    
    groupMessagesPolling = setInterval(async () => {
        if (!currentGroup) return;
        
        const messages = await loadGroupMessages(currentGroup.id);
        displayGroupMessages(messages);
    }, 2000);
}

async function loadGroupMessages(groupId) {
    const objects = await listObjects(`groupMessages/${groupId}/`);
    const messages = [];
    
    for (const obj of objects) {
        const msg = await readObject(obj.Key);
        if (msg) messages.push(msg);
    }
    
    messages.sort((a, b) => a.timestamp - b.timestamp);
    return messages;
}

function displayGroupMessages(messages) {
    const messagesArea = document.getElementById("messagesArea");
    if (!messagesArea) return;
    
    if (messages.length === 0) {
        messagesArea.innerHTML = '<div class="no-chat"><p>💬 Нет сообщений</p><p style="font-size: 12px;">Напишите первое сообщение!</p></div>';
        return;
    }
    
    let lastDateGroup = null;
    let html = '';
    messages.forEach(msg => {
        const dateInfo = formatMessageDate(msg.timestamp);
        if (lastDateGroup !== dateInfo.dateGroup) {
            html += `<div class="date-separator">${dateInfo.dateGroup}</div>`;
            lastDateGroup = dateInfo.dateGroup;
        }
        const isSent = msg.senderId === getCurrentUser().id;
        const senderName = msg.senderName || 'Неизвестный';
        const isAdmin = msg.senderRole === 'admin';
        const roleLabel = isAdmin ? '<span style="font-size: 10px; color: #075e54;"> (Администратор)</span>' : '';
        const avatar = getAvatar(senderName);
        
        html += `
            <div class="message ${isSent ? 'sent' : 'received'}">
                <div class="message-avatar">${avatar}</div>
                <div class="message-bubble">
                    <div class="message-sender" style="font-size: 12px; font-weight: bold; color: #075e54; margin-bottom: 2px;">${escapeHtml(senderName)}${roleLabel}</div>
                    <div class="message-text">${escapeHtml(msg.text)}</div>
                    <div class="message-time">${dateInfo.timeOnly}</div>
                </div>
            </div>
        `;
    });
    messagesArea.innerHTML = html;
    messagesArea.scrollTop = messagesArea.scrollHeight;
}

window.sendGroupMessage = async function() {
    const messageInput = document.getElementById("messageInput");
    const text = messageInput.value.trim();
    if (!text || !currentGroup) return;
    
    try {
        const user = getCurrentUser();
        const role = currentGroup.members?.find(m => m.id === user.id)?.role || 'member';
        const messageId = generateId();
        
        const messageData = {
            id: messageId,
            groupId: currentGroup.id,
            senderId: user.id,
            senderName: user.username,
            senderRole: role,
            text: text,
            timestamp: Date.now(),
            type: 'text'
        };
        
        await saveObject(`groupMessages/${currentGroup.id}/${messageId}.json`, messageData);
        
        // Обновляем последнее сообщение в группе
        currentGroup.lastMessage = text;
        currentGroup.lastMessageTime = Date.now();
        await saveObject(`groups/${currentGroup.id}.json`, currentGroup);
        
        messageInput.value = "";
        playNotification(true);
    } catch (err) {
        console.error("Ошибка отправки сообщения в группу:", err);
        alert("Не удалось отправить сообщение");
    }
};

window.createGroup = async function() {
    const name = document.getElementById("groupName").value.trim();
    const description = document.getElementById("groupDescription").value.trim();
    if (!name) {
        alert("Введите название группы");
        return;
    }
    
    const user = getCurrentUser();
    if (!user) {
        alert("Ошибка: пользователь не авторизован");
        return;
    }
    
    try {
        const groupId = generateId();
        const groupData = {
            id: groupId,
            name: name,
            description: description,
            createdBy: user.id,
            createdAt: Date.now(),
            memberCount: 1,
            lastMessage: "",
            lastMessageTime: 0,
            members: [{
                id: user.id,
                role: "admin",
                joinedAt: Date.now()
            }]
        };
        
        await saveObject(`groups/${groupId}.json`, groupData);
        
        alert("Группа создана!");
        window.closeCreateGroupModal();
        
        await loadGroups();
        if (typeof window.switchTab === 'function') {
            window.switchTab('groups');
        }
    } catch (err) {
        console.error("Ошибка создания группы:", err);
        alert("Не удалось создать группу");
    }
};

window.closeGroupChat = function() {
    if (groupMessagesPolling) {
        clearInterval(groupMessagesPolling);
        groupMessagesPolling = null;
    }
    currentGroup = null;
};

window.handleGroupKeyPress = function(event) {
    if (event.key === "Enter") {
        window.sendGroupMessage();
    }
};

window.openCreateGroupModal = function() {
    const modal = document.getElementById("createGroupModal");
    if (modal) modal.style.display = "flex";
};

window.closeCreateGroupModal = function() {
    const modal = document.getElementById("createGroupModal");
    if (modal) modal.style.display = "none";
};

window.acceptGroupInvite = async function(inviteId, groupId) {
    const user = getCurrentUser();
    if (!user) return;
    
    try {
        // Загружаем группу
        const group = await readObject(`groups/${groupId}.json`);
        if (!group) {
            alert("Группа не найдена");
            return;
        }
        
        // Добавляем участника
        if (!group.members) group.members = [];
        group.members.push({
            id: user.id,
            role: "member",
            joinedAt: Date.now()
        });
        group.memberCount = group.members.length;
        
        await saveObject(`groups/${groupId}.json`, group);
        
        // Удаляем приглашение
        const invitesPath = `groupInvites/${user.id}.json`;
        const invites = await readObject(invitesPath) || [];
        const filteredInvites = invites.filter(i => i.groupId !== groupId);
        await saveObject(invitesPath, filteredInvites);
        
        alert("Вы присоединились к группе!");
        await loadGroups();
    } catch (err) {
        console.error("Ошибка принятия приглашения:", err);
        alert("Не удалось принять приглашение");
    }
};

window.rejectGroupInvite = async function(inviteId) {
    const user = getCurrentUser();
    if (!user) return;
    
    try {
        const invitesPath = `groupInvites/${user.id}.json`;
        const invites = await readObject(invitesPath) || [];
        const filteredInvites = invites.filter(i => i.id !== inviteId);
        await saveObject(invitesPath, filteredInvites);
        alert("Приглашение отклонено");
    } catch (err) {
        console.error("Ошибка отклонения приглашения:", err);
        alert("Не удалось отклонить приглашение");
    }
};