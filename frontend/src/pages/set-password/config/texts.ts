export const SET_PASSWORD_TEXTS = {
  TITLE: 'Создайте пароль',
  RECOVERY_TITLE: 'Новый пароль',
  LOGIN: 'Логин',
  SUBMIT: 'Создать пароль и войти',
  SUBMITTING: 'Создаём пароль',
  RECOVERY_SUBMIT: 'Сохранить пароль и войти',
  RECOVERY_SUBMITTING: 'Сохраняем пароль',
  RECOVERY_SUCCESS_TITLE: 'Пароль обновлён',
  RECOVERY_SUCCESS_TEXT: 'Новый пароль сохранён, прежние сеансы завершены.',
  RECOVERY_SUCCESS_ACTION: 'Перейти в кабинет',
  LOADING_LABEL: 'Загружаем ссылку',
  INVALID_TITLE: 'Ссылка недействительна',
  INVALID_TEXT:
    'Ссылка уже использована или прошло больше 72 часов. Попросите администратора отправить приглашение заново.',
  INVALID_RECOVERY_TEXT:
    'Ссылка уже использована, повреждена или прошло больше 30 минут. Запросите новую ссылку для восстановления пароля.',
  INVALID_ACTION: 'Перейти ко входу',
  REQUEST_NEW_LINK: 'Запросить новую ссылку',
} as const;

export const ROLE_AS: Record<string, string> = {
  client: 'клиента',
  courier: 'курьера',
  manager: 'менеджера',
};
