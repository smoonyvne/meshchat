// friends.js — адаптированный для Timeweb Cloud
import { 
    getUser, saveUser, getFriends, addFriend, removeFriend,
    readObject, saveObject, deleteObject, generateId
} from './s3-client.js';

async function sendFriendRequest(userId, userName) {
    if (!window.currentUser) {
        alert("Ошибка: пользователь не авторизован");
        return;
    }
    try {
        // Загружаем существующие заявки пользователя
        const friendRequestsPath = `friendRequests/${userId}.json`;
        let friendRequests = await readObject(friendRequestsPath) || [];
        
        // Проверяем, нет ли уже заявки
        const existing = friendRequests.find(r => r.fromId === window.currentUser.id);
        if (existing) {
            alert(`Заявка уже отправлена`);
            return;
        }
        
        // Добавляем новую заявку
        friendRequests.push({
            id: generateId(),
            fromId: window.currentUser.id,
            fromName: window.currentUser.username,
            requestDate: Date.now()
        });
        
        await saveObject(friendRequestsPath, friendRequests);
        alert(`Заявка отправлена пользователю ${userName}`);
        
        // Обновляем локальные данные
        await window.loadFriendRequests();
        if (typeof window.globalSearch === 'function') window.globalSearch();
    } catch (error) {
        console.error("Ошибка отправки заявки:", error);
        alert("Ошибка при отправке заявки");
    }
}

async function acceptFriendRequest(userId, userName) {
    if (!window.currentUser) {
        alert("Ошибка: пользователь не авторизован");
        return;
    }
    try {
        // Добавляем друга для текущего пользователя
        await addFriend(window.currentUser.id, userId, userName);
        
        // Добавляем текущего пользователя в друзья к другому
        await addFriend(userId, window.currentUser.id, window.currentUser.username);
        
        // Удаляем заявку
        const friendRequestsPath = `friendRequests/${window.currentUser.id}.json`;
        let friendRequests = await readObject(friendRequestsPath) || [];
        friendRequests = friendRequests.filter(r => r.fromId !== userId);
        await saveObject(friendRequestsPath, friendRequests);
        
        alert(`Вы теперь друзья с ${userName}!`);
        
        // Обновляем данные
        await window.loadFriends();
        await window.loadFriendRequests();
        
        // Если открыта вкладка друзей, обновляем список
        if (window.currentTab === 'friends' && window.renderFriendsList) {
            window.renderFriendsList();
        }
        // Если открыта вкладка заявок, переключаемся на друзей
        if (window.currentTab === 'requests') {
            window.switchTab('friends');
        }
        if (typeof window.globalSearch === 'function') window.globalSearch();
        window.updateRequestsBadge();
    } catch (error) {
        console.error("Ошибка принятия заявки:", error);
        alert("Ошибка при принятии заявки");
    }
}

async function rejectFriendRequest(userId) {
    if (!window.currentUser) {
        alert("Ошибка: пользователь не авторизован");
        return;
    }
    try {
        // Удаляем заявку
        const friendRequestsPath = `friendRequests/${window.currentUser.id}.json`;
        let friendRequests = await readObject(friendRequestsPath) || [];
        friendRequests = friendRequests.filter(r => r.fromId !== userId);
        await saveObject(friendRequestsPath, friendRequests);
        
        alert("Заявка отклонена");
        
        // Обновляем данные
        await window.loadFriendRequests();
        if (window.currentTab === 'requests' && window.renderRequestsList) {
            window.renderRequestsList(window.getGroupInvites ? window.getGroupInvites() : []);
        }
        window.updateRequestsBadge();
        if (typeof window.globalSearch === 'function') window.globalSearch();
    } catch (error) {
        console.error("Ошибка отклонения заявки:", error);
        alert("Ошибка при отклонении заявки");
    }
}

async function removeFriend(userId, userName) {
    if (!window.currentUser) {
        alert("Ошибка: пользователь не авторизован");
        return;
    }
    try {
        // Удаляем друга у текущего пользователя
        await removeFriend(window.currentUser.id, userId);
        
        // Удаляем текущего пользователя из друзей другого
        await removeFriend(userId, window.currentUser.id);
        
        alert(`Пользователь ${userName} удалён из друзей`);
        
        // Обновляем данные
        await window.loadFriends();
        
        // Обновляем интерфейс, если открыта вкладка друзей
        if (window.currentTab === 'friends' && window.renderFriendsList) {
            window.renderFriendsList();
        }
        // Обновляем бейдж заявок
        if (window.updateRequestsBadge) window.updateRequestsBadge();
        
        // Если чат с этим пользователем был открыт, закрываем его
        if (window.currentChatUser && window.currentChatUser.id === userId) {
            window.closeCurrentChat();
        }
    } catch (error) {
        console.error("Ошибка удаления друга:", error);
        alert("Не удалось удалить друга");
    }
}

// Экспортируем функции в глобальную область
window.sendFriendRequest = sendFriendRequest;
window.acceptFriendRequest = acceptFriendRequest;
window.rejectFriendRequest = rejectFriendRequest;
window.removeFriend = removeFriend;