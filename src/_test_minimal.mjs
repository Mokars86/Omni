// Minimal reproduction of the template literal structure from renderChatsTab

function test(state) {
  return `
    <div>
      ${(() => {
        const query = 'test';
        const filtered = [];

        if (filtered.length === 0) {
          return query
            ? `<div>No results for "${query}"</div>`
            : `<div>No conversations</div>`;
        }

        return filtered.map(chat => {
          return `
            <div data-id="${chat.id}">
              <span>${chat.name}</span>
            </div>
          `;
        }).join('');
      })()}
    </div>
  `;
}
