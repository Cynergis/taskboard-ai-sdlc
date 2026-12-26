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

function showTask(id) {
  for (const row of taskList.querySelectorAll("li.highlight")) row.classList.remove("highlight");
  const row = document.getElementById(`task-${id}`);
  if (!row) return;
  row.classList.add("highlight");
  row.scrollIntoView({ block: "center" });
}

// A row's button: it posts the action for this task, then draws the list again.
function taskButton(task, label, action) {
  const button = element("button", { type: "button", textContent: label });
  button.setAttribute("aria-label", `${label} ${task.title}`);
  button.addEventListener("click", () => run(async () => {
    await api(`/api/tasks/${task.id}/${action}`, {});
    await refresh();
  }));
  return button;
}

function renderTask(task, byId) {
  const details = [task.owner && `Owner: ${task.owner}`, task.dueDate && `Due: ${task.dueDate}`]
    .filter(Boolean)
    .join(" · ");
  const item = element("li", { id: `task-${task.id}` },
    element("span", { className: "title", textContent: task.title }),
    element("span", { className: "details", textContent: details }),
  );
  if (task.completedAt) {
    item.classList.add("done");
    item.append(
      element("span", { className: "status", textContent: "Done" }),
      taskButton(task, "Reopen", "reopen"),
    );
  } else {
    item.append(taskButton(task, "Complete", "complete"));
  }
  const earlier = task.duplicateOf !== null ? byId.get(task.duplicateOf) : undefined;
  if (earlier) {
    const link = element("a", { href: `#task-${earlier.id}`, textContent: earlier.title });
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showTask(earlier.id);
    });
    item.append(element("p", { className: "banner" }, "Possible duplicate of ", link));
  }
  return item;
}

async function refresh() {
  const tasks = await api(`/api/lists/${listSelect.value}/tasks`);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  taskList.replaceChildren(...tasks.map((t) => renderTask(t, byId)));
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
