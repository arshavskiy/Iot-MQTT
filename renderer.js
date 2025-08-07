// Listen for clear-all from main
window.electronAPI.onClearAll(() => {
    document.getElementById('output').textContent = '🧹 Chip list cleared.';
});

window.electronAPI.onSerialData((chip) => {
    const output = document.getElementById('output');
    output.textContent = `✅ New Chip ID: ${chip.id} counter: ${chip.counter}, Siq Num ${chip.number}`;
});