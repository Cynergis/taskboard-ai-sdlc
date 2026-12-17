const listSelect = document.querySelector("#list");
const form = document.querySelector("#new-task");
const taskList = document.querySelector("#tasks");
const errorBox = document.querySelector("#error");

async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? data.message ?? "Request failed");
  return data;
}

function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function renderTask(task) {
  const details = [task.owner && `Owner: ${task.owner}`, task.dueDate && `Due: ${task.dueDate}`]
    .filter(Boolean)
    .join(" · ");
  const item = element("li", { id: `task-${task.id}` },
    element("span", { className: "title", textContent: task.title }),
    element("span", { className: "details", textContent: details }),
  );
  if (task.completedAt) {
    item.classList.add("done");
    item.append(element("span", { className: "status", textContent: "Done" }));
  } else {
    const button = element("button", { type: "button", textContent: "Complete" });
    button.setAttribute("aria-label", `Complete ${task.title}`);
    button.addEventListener("click", () => run(async () => {
      await api(`/api/tasks/${task.id}/complete`, {});
      await refresh();
    }));
    item.append(button);
  }
  return item;
}

async function refresh() {
  const tasks = await api(`/api/lists/${listSelect.value}/tasks`);
  taskList.replaceChildren(...tasks.map(renderTask));
}

async function run(action) {
  errorBox.hidden = true;
  try {
    await action();
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    const { title, owner, dueDate } = Object.fromEntries(new FormData(form));
    await api(`/api/lists/${listSelect.value}/tasks`, {
      title,
      owner: owner || null,
      dueDate: dueDate || null,
    });
    form.reset();
    await refresh();
  });
});
listSelect.addEventListener("change", () => run(refresh));

run(async () => {
  const lists = await api("/api/lists");
  listSelect.replaceChildren(...lists.map((l) => element("option", { value: l.id, textContent: l.name })));
  await refresh();
});
