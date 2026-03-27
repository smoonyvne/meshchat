// auth.js — адаптированный для Timeweb Cloud
import { 
    getUserByUsername, getUserByPhone, saveUser, getAllUsers, generateId
} from './s3-client.js';

function showMessage(text, isError = true) {
  const messageDiv = document.getElementById('message');
  if (!messageDiv) return;
  messageDiv.innerHTML = `<div class="${isError ? 'error-message' : 'success-message'}">${text}</div>`;
  setTimeout(() => {
    messageDiv.innerHTML = '';
  }, 3000);
}

async function checkUserExists(username, phone) {
  // Проверка по логину
  const existingByUsername = await getUserByUsername(username);
  if (existingByUsername) {
    return { exists: true, message: "Пользователь с таким логином уже существует" };
  }
  
  // Проверка по телефону
  const existingByPhone = await getUserByPhone(phone);
  if (existingByPhone) {
    return { exists: true, message: "Пользователь с таким номером телефона уже зарегистрирован" };
  }
  
  return { exists: false };
}

export async function register() {
  const username = document.getElementById("username")?.value.trim();
  const phone = document.getElementById("phone")?.value.trim();
  const password = document.getElementById("password")?.value;

  if (!username || !phone || !password) {
    showMessage("❌ Заполните все поля!");
    return;
  }
  if (username.length < 3) {
    showMessage("❌ Логин должен быть не менее 3 символов");
    return;
  }
  if (phone.length < 5) {
    showMessage("❌ Введите корректный номер телефона");
    return;
  }
  if (password.length < 4) {
    showMessage("❌ Пароль должен быть не менее 4 символов");
    return;
  }

  try {
    const check = await checkUserExists(username, phone);
    if (check.exists) {
      showMessage(`❌ ${check.message}`);
      return;
    }

    const userId = generateId();
    const userData = {
      id: userId,
      username: username,
      phone: phone,
      password: password,
      online: true,
      createdAt: Date.now(),
      lastSeen: Date.now(),
      friends: [],
      friendRequests: [],
      avatar: `https://ui-avatars.com/api/?background=667eea&color=fff&name=${username.charAt(0)}`
    };

    await saveUser(userId, userData);

    showMessage("✅ Регистрация успешна! Теперь можете войти", false);
    document.getElementById("username").value = "";
    document.getElementById("phone").value = "";
    document.getElementById("password").value = "";
  } catch (error) {
    console.error("Ошибка регистрации:", error);
    showMessage("❌ Ошибка регистрации. Попробуйте позже");
  }
}

export async function login() {
  const username = document.getElementById("login_username")?.value.trim();
  const password = document.getElementById("login_password")?.value;

  if (!username || !password) {
    showMessage("❌ Введите логин и пароль");
    return;
  }

  try {
    // Ищем пользователя по логину
    const user = await getUserByUsername(username);
    
    if (!user) {
      showMessage("❌ Неверный логин или пароль");
      return;
    }
    
    if (user.password !== password) {
      showMessage("❌ Неверный логин или пароль");
      return;
    }

    // Обновляем статус онлайн
    user.online = true;
    user.lastSeen = Date.now();
    await saveUser(user.id, user);

    const userData = { id: user.id, ...user };
    localStorage.setItem("user", JSON.stringify(userData));

    showMessage(`✅ Добро пожаловать, ${user.username}!`, false);
    setTimeout(() => {
      window.location.href = "chat.html";
    }, 1000);
  } catch (error) {
    console.error("Ошибка входа:", error);
    showMessage("❌ Ошибка входа. Попробуйте позже");
  }
}

// Добавляем функции в глобальную область для доступа из onclick
window.register = register;
window.login = login;