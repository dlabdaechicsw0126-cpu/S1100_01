const connectionState = document.getElementById('connectionState');
const connectionLabel = document.getElementById('connectionLabel');
const connectionHelp = document.getElementById('connectionHelp');
const connectButton = document.getElementById('connectButton');
const disconnectButton = document.getElementById('disconnectButton');
const motorPulseButton = document.getElementById('motorPulseButton');
const testButton = document.getElementById('testButton');
const stopButton = document.getElementById('stopButton');
const quickStopButton = document.getElementById('quickStopButton');
const eventLog = document.getElementById('eventLog');

let port = null;
let reader = null;
let readerTask = null;
let disconnectRequested = false;
const encoder = new TextEncoder();

function setConnected(connected) {
  connectionState.dataset.state = connected ? 'connected' : 'disconnected';
  connectionLabel.textContent = connected ? '보드 연결됨' : '보드 연결 안 됨';
  connectionHelp.textContent = connected
    ? '연결되었습니다. 실제 A2 버튼을 누르거나 시험 시작을 눌러 동작을 확인하세요.'
    : 'Chrome에서 연결을 누르고 Arduino Uno가 연결된 포트를 선택하세요.';
  connectButton.disabled = connected || !('serial' in navigator);
  disconnectButton.disabled = !connected;
  motorPulseButton.disabled = !connected;
  testButton.disabled = !connected;
  stopButton.disabled = !connected;
  quickStopButton.disabled = !connected;
}

function appendLog(message, kind = '') {
  const empty = eventLog.querySelector('.empty-log');
  if (empty) empty.remove();

  const item = document.createElement('li');
  if (kind) item.dataset.kind = kind;
  const time = document.createElement('time');
  time.textContent = new Intl.DateTimeFormat('ko-KR', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).format(new Date());
  const text = document.createElement('span');
  text.textContent = message;
  item.append(time, text);
  eventLog.prepend(item);

  while (eventLog.children.length > 80) eventLog.lastElementChild.remove();
}

function handleMessage(line) {
  const parts = line.trim().split(',');
  const [type, value, extra] = parts;
  if (!type) return;

  switch (type) {
    case 'READY':
      appendLog('보드 준비 완료', 'ready');
      break;
    case 'BUTTON':
      document.getElementById('buttonValue').textContent = value === 'ON' ? '눌림' : '대기';
      document.getElementById('buttonNote').textContent = value === 'ON' ? 'A2에서 입력 감지' : '버튼 입력을 기다립니다';
      appendLog(value === 'ON' ? 'A2 버튼 입력 감지' : 'A2 버튼 해제');
      break;
    case 'LED':
      document.getElementById('ledValue').textContent = value === 'ON' ? '켜짐' : '꺼짐';
      appendLog(value === 'ON' ? 'A0·A4 LED 켜짐' : 'A0·A4 LED 꺼짐');
      break;
    case 'DIST':
      if (value === 'NO_ECHO') {
        document.getElementById('distanceValue').textContent = '—';
        document.getElementById('distanceNote').textContent = '응답 신호 없음';
      } else {
        const distance = Number(value);
        document.getElementById('distanceValue').textContent = Number.isFinite(distance) ? String(distance) : '—';
        document.getElementById('distanceNote').textContent = Number.isFinite(distance)
          ? (distance < 10 ? '10cm 미만 · 정지 기준 도달' : '10cm 이상 · 모터 작동 구간')
          : '거리값을 읽을 수 없음';
      }
      break;
    case 'MOTOR':
      document.getElementById('motorValue').textContent = value === 'ON' ? '작동' : '정지';
      document.getElementById('motorNote').textContent = value === 'ON'
        ? 'A5 드라이버 출력 HIGH'
        : 'A5 드라이버 출력 LOW';
      appendLog(value === 'ON' ? 'A5 모터 작동' : 'A5 모터 정지');
      break;
    case 'MOTORTEST':
      appendLog(value === 'START' ? 'A5 모터 1초 출력 시험 시작' : 'A5 모터 1초 출력 시험 완료');
      break;
    case 'RUN':
      if (value === 'START') {
        appendLog('시험 동작 시작');
      } else if (value === 'STOP') {
        appendLog(extra === 'NEAR' ? '10cm 미만 감지 · 모터 정지' : '시험 동작 정지');
      }
      break;
    default:
      appendLog(line);
  }
}

async function readSerial(activePort) {
  const textDecoder = new TextDecoder();
  let pendingText = '';
  reader = activePort.readable.getReader();

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      pendingText += textDecoder.decode(value, { stream: true });
      const lines = pendingText.split(/\r?\n/);
      pendingText = lines.pop() ?? '';
      for (const line of lines) {
        if (line.trim()) handleMessage(line);
      }
    }
  } catch (error) {
    if (!disconnectRequested) appendLog(`연결 오류: ${error.message}`);
  } finally {
    reader.releaseLock();
    reader = null;
    try {
      await activePort.close();
    } catch {
      // The USB device may already have been unplugged.
    }
    if (port === activePort) port = null;
    setConnected(false);
  }
}

async function connectBoard() {
  if (!('serial' in navigator)) {
    appendLog('이 브라우저에서는 Web Serial을 사용할 수 없습니다. Chrome으로 열어주세요.');
    return;
  }

  try {
    disconnectRequested = false;
    port = await navigator.serial.requestPort();
    await port.open({ baudRate: 115200 });
    setConnected(true);
    appendLog('USB 직렬 포트 연결 완료 · 115200 baud');
    readerTask = readSerial(port);
    await readerTask;
  } catch (error) {
    if (error.name !== 'NotFoundError') appendLog(`포트 연결 실패: ${error.message}`);
    if (!port) setConnected(false);
  }
}

async function disconnectBoard(sendStopFirst = true) {
  if (sendStopFirst && port) {
    await sendCommand('STOP');
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  disconnectRequested = true;
  if (reader) {
    try {
      await reader.cancel();
    } catch {
      // The reader may already be closed.
    }
  }
  if (readerTask) await readerTask;
  port = null;
  readerTask = null;
  setConnected(false);
  appendLog('USB 직렬 포트 연결 해제');
}

async function sendCommand(command) {
  if (!port?.writable) return false;
  let writer;
  try {
    writer = port.writable.getWriter();
    await writer.write(encoder.encode(`${command}\n`));
    appendLog(command === 'TEST' ? '시험 시작 명령 전송' : '정지 명령 전송');
    return true;
  } catch (error) {
    appendLog(`명령 전송 실패: ${error.message}`);
    return false;
  } finally {
    writer?.releaseLock();
  }
}

connectButton.addEventListener('click', connectBoard);
disconnectButton.addEventListener('click', disconnectBoard);
motorPulseButton.addEventListener('click', () => sendCommand('MOTOR_PULSE'));
testButton.addEventListener('click', () => sendCommand('TEST'));
stopButton.addEventListener('click', () => sendCommand('STOP'));
quickStopButton.addEventListener('click', () => sendCommand('STOP'));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && port) {
    event.preventDefault();
    sendCommand('STOP');
  }
});
document.getElementById('clearLogButton').addEventListener('click', () => {
  eventLog.replaceChildren();
  const empty = document.createElement('li');
  empty.className = 'empty-log';
  empty.textContent = '새 기록을 기다립니다.';
  eventLog.append(empty);
});

if (!('serial' in navigator)) {
  connectButton.disabled = true;
  connectionHelp.textContent = 'Chrome에서 이 주소를 열어야 USB 직렬 연결을 사용할 수 있습니다.';
} else {
  navigator.serial.addEventListener('disconnect', (event) => {
    if (event.port === port) {
      appendLog('보드 연결이 끊겼습니다.');
      disconnectBoard(false);
    }
  });
}
