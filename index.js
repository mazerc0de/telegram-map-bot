const TelegramBot = require('node-telegram-bot-api');
const io = require('socket.io-client');

const TOKEN = '8073162274:AAH9HKEUu6qTIJSAYne3i7HA6jWKvlNEjFU';
const bot = new TelegramBot(TOKEN, { polling: true });

const socket = io('https://matrp.ru', {
  path: '/sockets',
  query: { page: 'map' },
  transports: ['websocket']
});

let mapsData = null;
let leaderboardData = null;
const userSession = {};

socket.on('connect', () => {
  console.log('[DEBUG] WebSocket connected');
});
socket.on('disconnect', () => {
  console.log('[DEBUG] WebSocket disconnected');
});
socket.on('error', (error) => {
  console.error('[ERROR] WebSocket error:', error);
});

async function fetchMapData() {
  return new Promise((resolve, reject) => {
    socket.emit('site', { type: 'maps' }, res => {
      if (!res) reject(new Error('Не удалось получить данные карты'));
      else {
        mapsData = res;
        resolve(res);
      }
    });
  });
}

async function fetchLeaderboardData(type, serverId) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Тайм-аут: сервер не ответил за 10 секунд'));
    }, 10000);

    let requestPayload = { type: `leaderboard/${type}`, server: serverId };
    if (serverId === '0') {
      requestPayload = { type: `leaderboard/${type}` };
    }

    socket.emit('site', requestPayload, res => {
      clearTimeout(timeout);
      if (serverId === '0' && (!res || !res.data || res.data.length === 0)) {
        socket.emit('site', { type: `leaderboard/${type}`, server: null }, res2 => {
          if (!res2 || !res2.data) {
            reject(new Error('Не удалось получить данные таблицы лидеров: пустой ответ или неверный формат'));
          } else {
            if (!leaderboardData) leaderboardData = {};
            if (!leaderboardData[serverId]) leaderboardData[serverId] = {};
            const limit = type === 'money' ? 100 : 20;
            leaderboardData[serverId][type] = res2.data.slice(0, limit);
            resolve(res2.data.slice(0, limit));
          }
        });
      } else {
        if (!res || !res.data) {
          reject(new Error('Не удалось получить данные таблицы лидеров: пустой ответ или неверный формат'));
        } else {
          if (!leaderboardData) leaderboardData = {};
          if (!leaderboardData[serverId]) leaderboardData[serverId] = {};
          const limit = type === 'money' ? 100 : 20;
          leaderboardData[serverId][type] = res.data.slice(0, limit);
          resolve(res.data.slice(0, limit));
        }
      }
    });
  });
}

function getCategoryName(key) {
  return {
    houses: 'Жильё',
    garages: 'Гаражи',
    fuel_stations: 'Заправки',
    business: 'Бизнесы'
  }[key] || key;
}

function getLeaderboardTypeName(type) {
  return {
    money: '💰 Деньги',
    family: '👨‍👩‍👧‍👦 Семьи'
  }[type] || type;
}

function getMainMenuButtons() {
  return [
    [
      { text: '🗺 Карта', callback_data: 'map_start' },
      { text: '📊 Таблица лидеров', callback_data: 'leaderboard_menu' }
    ]
  ];
}

function getServerButtons(context = 'map') {
  const buttons = [];
  if (context === 'map') {
    for (let i = 1; i <= 32; i += 4) {
      const row = [0, 1, 2, 3].map(j => ({
        text: `Сервер ${i + j}`,
        callback_data: `${context}_server_${i + j}`
      })).filter(btn => parseInt(btn.callback_data.split('_')[2]) <= 32);
      buttons.push(row);
    }
    buttons.push([{ text: '🔙 Назад', callback_data: 'back_to_main' }]);
  } else {
    buttons.push([{ text: '🌐 Все сервера', callback_data: `${context}_server_0` }]);
    for (let i = 1; i <= 32; i += 4) {
      const row = [0, 1, 2, 3].map(j => ({
        text: `Сервер ${i + j}`,
        callback_data: `${context}_server_${i + j}`
      })).filter(btn => parseInt(btn.callback_data.split('_')[2]) <= 32);
      buttons.push(row);
    }
    buttons.push([{ text: '🔙 Назад', callback_data: 'leaderboard_menu' }]);
  }
  return buttons;
}

function getCategoryButtons() {
  return [
    [
      { text: '🏠 Жильё', callback_data: 'map_cat_houses' },
      { text: '🅿️ Гаражи', callback_data: 'map_cat_garages' }
    ],
    [
      { text: '⛽️ Заправки', callback_data: 'map_cat_fuel_stations' },
      { text: '🏢 Бизнесы', callback_data: 'map_cat_business' }
    ],
    [{ text: '🔙 Назад к серверам', callback_data: 'map_back_servers' }]
  ];
}

function getFilterButtons() {
  return [
    [
      { text: '🟢 Только свободные', callback_data: 'map_filter_free' },
      { text: '🔴 Только занятые', callback_data: 'map_filter_busy' }
    ],
    [
      { text: '📋 Все объекты', callback_data: 'map_filter_all' },
      { text: '🔙 Назад', callback_data: 'map_back_categories' }
    ],
    [
      { text: '🔼 Сортировать по ID', callback_data: 'map_sort_id' },
      { text: '🔼 Сортировать по цене', callback_data: 'map_sort_price' }
    ]
  ];
}

function getLeaderboardMenuButtons() {
  return [
    [
      { text: '💰 Топ по деньгам', callback_data: 'choose_money_server' },
      { text: '👨‍👩‍👧‍👦 Топ по семьям', callback_data: 'choose_family_server' }
    ],
    [{ text: '🔙 Назад', callback_data: 'back_to_main' }]
  ];
}

function getLeaderboardNavigationButtons(leaderboardType) {
  return [
    [
      { text: '🔙 Назад', callback_data: 'leaderboard_menu' },
      { text: '🌐 Выбрать сервер', callback_data: `choose_${leaderboardType}_server` }
    ]
  ];
}

function getPaginationButtons(chatId, itemsLength) {
  const session = userSession[chatId];
  const totalPages = Math.ceil(itemsLength / 10);
  const currentPage = session.page || 1;
  const buttons = [];

  if (currentPage > 1) buttons.push({ text: '⬅️ Назад', callback_data: 'map_page_prev' });
  if (currentPage < totalPages) buttons.push({ text: '➡️ Вперёд', callback_data: 'map_page_next' });

  return buttons.length > 0
    ? [buttons, [{ text: '🔙 Назад', callback_data: 'map_back_filters' }]]
    : [[{ text: '🔙 Назад', callback_data: 'map_back_filters' }]];
}

function isFree(item, category) {
  if (category === 'garages') {
    return !item.owner || item.owner_name === '' || item.owner_name === 'отсутствует';
  } else {
    return (
      !(item.owner_id || item.owner) ||
      item.owner_name === '' ||
      item.owner_name === 'отсутствует' ||
      item.owner_name === 'Неизвестный игрок'
    );
  }
}

function getFilteredItems(session, searchTerm = null) {
  const { serverId, category, filter } = session;
  if (!mapsData || !mapsData[serverId] || !mapsData[serverId][category]) return [];

  let items = [...mapsData[serverId][category]];

  if (filter === 'free') {
    items = items.filter(item => isFree(item, category));
  } else if (filter === 'busy') {
    items = items.filter(item => !isFree(item, category));
  }

  if (searchTerm) {
    items = items.filter(item =>
      (item.owner_name || '').toLowerCase().includes(searchTerm.toLowerCase())
    );
  }

  if (session.sort === 'price') {
    items.sort((a, b) => (a.price || 0) - (b.price || 0));
  } else if (session.sort === 'id') {
    items.sort((a, b) => (a.id || 0) - (b.id || 0));
  }

  return items;
}

function getLeaderboardItems(session) {
  const { serverId, leaderboardType } = session;
  if (!leaderboardData || !leaderboardData[serverId] || !leaderboardData[serverId][leaderboardType]) return [];
  return [...leaderboardData[serverId][leaderboardType]];
}

function formatScore(score) {
  if (score >= 1_000_000_000) return `${(score / 1_000_000_000).toFixed(1)} млрд`;
  if (score >= 1_000_000) return `${(score / 1_000_000).toFixed(1)} млн`;
  if (score >= 1_000) return `${(score / 1_000).toFixed(1)} тыс`;
  return score.toString();
}

function formatItem(category, item) {
  const name = category === 'houses' ? `Дом #${item.id || '???'}` :
               category === 'garages' ? `Гараж #${item.id || '???'}` :
               category === 'fuel_stations' ? `${item.name || 'АЗС'} (ID: ${item.id || '???'})` :
               item.name || 'Неизвестно';

  const price = item.price !== undefined ? `${item.price.toLocaleString()} руб.` : '???';
  const owner = item.owner_name || 'отсутствует';
  const isBusy = category === 'garages' ? (item.owner > 0 || item.owner_name) : 
                 (item.owner_id > 0 || item.owner || item.owner_name);
  const status = isBusy ? '🔴 Занято' : '🟢 Свободно';
  let extra = '';

  if (category === 'fuel_stations') {
    const fuelPrice = item.fuel_price || item.fuelPrice || '???';
    extra += `⛽ <b>${item.name || 'АЗС'}</b>\n`;
    extra += `💧 Цена топлива: ${fuelPrice} руб./л\n`;
  }

  return `${extra}<b>${name}</b>\n💰 ${price}\n🙎 Владелец: ${owner}\n${status}`;
}

function formatLeaderboardItem(type, item, rank) {
  return `${rank}. <b>${item.name || 'Неизвестно'}</b> — <code>${formatScore(item.score)}</code>`;
}

function sendPaginatedList(chatId, items, messageId, context = 'map', query) {
  const session = userSession[chatId];
  let message;
  let replyMarkup;

  if (context === 'map') {
    const page = session.page || 1;
    const perPage = 10;
    const start = (page - 1) * perPage;
    const end = start + perPage;
    const pageItems = items.slice(start, end);
    const totalPages = Math.ceil(items.length / perPage);

    if (!pageItems.length && !items.length) {
      message = `🚫 Данные для категории "${getCategoryName(session.category)}" на сервере ${session.serverId} отсутствуют.`;
      replyMarkup = { inline_keyboard: [[{ text: '🔙 Назад', callback_data: 'map_back_filters' }]] };
    } else {
      message = pageItems.map(item => formatItem(session.category, item)).join('\n\n') +
        (totalPages > 1 ? `\n\nСтраница ${page} из ${totalPages}` : '');
      replyMarkup = { inline_keyboard: getPaginationButtons(chatId, items.length) };
    }
  } else {
    const now = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const serverLabel = session.serverId === '0' ? 'Все сервера' : `Сервер ${session.serverId}`;
    const limit = session.leaderboardType === 'money' ? 100 : 20;
    const displayItems = items.slice(0, limit);

    if (!displayItems.length && !items.length) {
      message = session.serverId === '0'
        ? `📭 Данных для таблицы лидеров "${getLeaderboardTypeName(session.leaderboardType)}" на сервере ${serverLabel} пока нет.\nПопробуйте выбрать конкретный сервер.`
        : `📭 Данных для таблицы лидеров "${getLeaderboardTypeName(session.leaderboardType)}" на сервере ${serverLabel} пока нет.`;
      replyMarkup = { inline_keyboard: getLeaderboardNavigationButtons(session.leaderboardType) };
    } else {
      message = `<b>${getLeaderboardTypeName(session.leaderboardType)} — ${serverLabel}</b>\n\n` +
        displayItems.map((item, index) => formatLeaderboardItem(session.leaderboardType, item, index + 1)).join('\n') +
        `\n\n🕓 Обновлено: ${now}`;
      replyMarkup = { inline_keyboard: getLeaderboardNavigationButtons(session.leaderboardType) };
    }
  }

  if (query && query.message.text === message && JSON.stringify(query.message.reply_markup) === JSON.stringify(replyMarkup)) {
    return;
  }

  bot.editMessageText(message || '📭 Нет данных для отображения.', {
    chat_id: chatId,
    message_id: messageId,
    parse_mode: 'HTML',
    reply_markup: replyMarkup
  }).catch(error => {});
}

bot.onText(/\/start/, async msg => {
  const chatId = msg.chat.id;
  const username = msg.from.first_name || msg.from.username || 'пользователь';
  userSession[chatId] = {};
  await bot.sendMessage(chatId, `👋🏻 Привет, ${username}!\nДля получения более подробной информации введи /help.\nДля открытия панели - /panel`, {
    parse_mode: 'HTML'
  });
});

bot.onText(/\/help/, async msg => {
  const chatId = msg.chat.id;
  await bot.sendMessage(chatId, '📘 <b>Список доступных команд:</b>\n/start - Начать заново\n/help - Помощь по командам\n/panel - Открыть главное меню', {
    parse_mode: 'HTML'
  });
});

bot.onText(/\/panel/, async msg => {
  const chatId = msg.chat.id;
  const username = msg.from.first_name || msg.from.username || 'пользователь';
  try {
    await fetchMapData();
    const sentMessage = await bot.sendMessage(chatId, `${username}, выберите нужный пункт ниже 👇`, {
      reply_markup: { inline_keyboard: getMainMenuButtons() },
      parse_mode: 'HTML'
    });
    userSession[chatId] = { messageId: sentMessage.message_id };
  } catch (error) {
    await bot.sendMessage(chatId, 'Ошибка при загрузке данных. Попробуйте позже.');
  }
});

bot.onText(/\/поиск (.+)/, (msg, match) => {
  const chatId = msg.chat.id;
  const ownerName = match[1].trim();
  const session = userSession[chatId] || {};

  if (!ownerName || !session.serverId || !session.category) {
    return bot.sendMessage(chatId, 'Сначала выберите сервер и категорию. Затем используйте команду: /поиск <имя>');
  }

  const items = getFilteredItems(session, ownerName);
  if (items.length === 0) {
    return bot.editMessageText('🚫 Владелец не найден.', {
      chat_id: chatId,
      message_id: session.messageId,
      reply_markup: { inline_keyboard: [[{ text: '🔙 Назад', callback_data: 'map_back_filters' }]] }
    });
  }

  session.search = ownerName;
  session.page = 1;
  sendPaginatedList(chatId, items, session.messageId, 'map');
});

bot.on('callback_query', async query => {
  const chatId = query.message.chat.id;
  const messageId = query.message.message_id;
  const data = query.data;
  const session = userSession[chatId] || {};
  session.messageId = messageId;
  userSession[chatId] = session;
  const username = query.from.first_name || query.from.username || 'пользователь';

  if (data === 'map_start') {
    return bot.editMessageText('Выберите сервер:', {
      chat_id: chatId,
      message_id: messageId,
      reply_markup: { inline_keyboard: getServerButtons('map') }
    });
  }

  if (data === 'leaderboard_menu') {
    return bot.editMessageText(`${username}, выберите нужный пункт ниже 👇`, {
      chat_id: chatId,
      message_id: messageId,
      reply_markup: { inline_keyboard: getLeaderboardMenuButtons() },
      parse_mode: 'HTML'
    });
  }

  if (data === 'back_to_main') {
    return bot.editMessageText(`${username}, выберите нужный пункт ниже 👇`, {
      chat_id: chatId,
      message_id: messageId,
      reply_markup: { inline_keyboard: getMainMenuButtons() },
      parse_mode: 'HTML'
    });
  }

  if (data.startsWith('choose_')) {
    const leaderboardType = data.split('_')[1];
    return bot.editMessageText('🌐 Выберите сервер:', {
      chat_id: chatId,
      message_id: messageId,
      reply_markup: { inline_keyboard: getServerButtons(leaderboardType) }
    });
  }

  if (data.match(/^(money|family)_server_\d+$/)) {
    const [leaderboardType, , serverId] = data.split('_');
    session.leaderboardType = leaderboardType;
    session.serverId = serverId;

    await bot.editMessageText('⏳ Загружаю данные...', {
      chat_id: chatId,
      message_id: messageId
    });

    try {
      await fetchLeaderboardData(leaderboardType, serverId);
      const items = getLeaderboardItems(session);
      sendPaginatedList(chatId, items, messageId, 'leaderboard', query);
    } catch (error) {
      return bot.editMessageText(`❌ Не удалось получить данные: ${error.message}`, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: getLeaderboardNavigationButtons(leaderboardType) }
      });
    }
  }

  if (data.startsWith('map_')) {
    if (!mapsData) {
      return bot.editMessageText('Данные карты недоступны. Попробуйте позже.', {
        chat_id: chatId,
        message_id: messageId
      });
    }

    if (data.startsWith('map_server_')) {
      session.serverId = data.split('_')[2];
      session.category = session.filter = session.sort = session.search = null;
      session.page = 1;
      return bot.editMessageText(`Сервер ${session.serverId} выбран. Выберите категорию:`, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: getCategoryButtons() }
      });
    }

    if (data.startsWith('map_cat_')) {
      session.category = data.slice(8);
      session.filter = session.sort = session.search = null;
      session.page = 1;
      return bot.editMessageText(`Выбрана категория: ${getCategoryName(session.category)}.\nВыберите фильтр:`, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: getFilterButtons() }
      });
    }

    if (data.startsWith('map_filter_') || data.startsWith('map_sort_')) {
      if (data.startsWith('map_filter_')) session.filter = data.split('_')[2];
      if (data.startsWith('map_sort_')) session.sort = data.split('_')[2];
      session.search = null;
      session.page = 1;

      const items = getFilteredItems(session);
      if (items.length === 0) {
        return bot.editMessageText('🚫 Объекты по выбранному фильтру не найдены.', {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: { inline_keyboard: [[{ text: '🔙 Назад', callback_data: 'map_back_filters' }]] }
        });
      }

      sendPaginatedList(chatId, items, messageId, 'map', query);
    }

    if (data === 'map_page_prev' || data === 'map_page_next') {
      const items = getFilteredItems(session);
      const totalPages = Math.ceil(items.length / 10);
      session.page = data === 'map_page_prev'
        ? Math.max(1, (session.page || 1) - 1)
        : Math.min(totalPages, (session.page || 1) + 1);
      sendPaginatedList(chatId, items, messageId, 'map', query);
    }

    if (data === 'map_back_filters') {
      return bot.editMessageText('Выберите фильтр:', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: getFilterButtons() }
      });
    }

    if (data === 'map_back_categories') {
      return bot.editMessageText('Выберите категорию:', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: getCategoryButtons() }
      });
    }

    if (data === 'map_back_servers') {
      return bot.editMessageText('Выберите сервер:', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: getServerButtons('map') }
      });
    }
  }

  bot.answerCallbackQuery(query.id);
});