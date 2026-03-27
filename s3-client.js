// s3-client.js — клиент для работы с API (без ключей!)

const API_URL = 'http://localhost:3000/api'; // замените на ваш сервер

// ========== Вспомогательные функции ==========
export function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// ========== Пользователи ==========
export async function getUser(userId) {
    const response = await fetch(`${API_URL}/users/${userId}`);
    if (!response.ok) throw new Error('Ошибка получения пользователя');
    return response.json();
}

export async function saveUser(userId, userData) {
    const response = await fetch(`${API_URL}/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData)
    });
    if (!response.ok) throw new Error('Ошибка сохранения пользователя');
    return response.json();
}

export async function createUser(userData) {
    const response = await fetch(`${API_URL}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData)
    });
    if (!response.ok) throw new Error('Ошибка создания пользователя');
    return response.json();
}

export async function getAllUsers() {
    const response = await fetch(`${API_URL}/users`);
    if (!response.ok) throw new Error('Ошибка получения пользователей');
    return response.json();
}

export async function getUserByUsername(username) {
    const users = await getAllUsers();
    return users.find(u => u.username === username);
}

export async function getUserByPhone(phone) {
    const users = await getAllUsers();
    return users.find(u => u.phone === phone);
}

// ========== Сообщения ==========
export async function saveMessage(messageId, messageData) {
    const response = await fetch(`${API_URL}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, ...messageData })
    });
    if (!response.ok) throw new Error('Ошибка сохранения сообщения');
    return response.json();
}

export async function getMessagesByChatId(chatId) {
    const response = await fetch(`${API_URL}/messages/${chatId}`);
    if (!response.ok) throw new Error('Ошибка получения сообщений');
    return response.json();
}

// ========== Группы ==========
export async function getGroups() {
    const response = await fetch(`${API_URL}/groups`);
    if (!response.ok) throw new Error('Ошибка получения групп');
    return response.json();
}

export async function saveGroup(groupId, groupData) {
    const response = await fetch(`${API_URL}/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupId, ...groupData })
    });
    if (!response.ok) throw new Error('Ошибка сохранения группы');
    return response.json();
}

// ========== Голосовые сообщения ==========
export async function uploadAudio(base64Audio, fileName) {
    const response = await fetch(`${API_URL}/upload-audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: base64Audio, fileName })
    });
    if (!response.ok) throw new Error('Ошибка загрузки аудио');
    return response.json();
}