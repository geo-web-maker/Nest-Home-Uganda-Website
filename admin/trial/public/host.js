/* eslint-disable -- plain browser script for the trial only */
// A stand-in for real data: the sealed frame must not be able to read it.
try { localStorage.setItem('trial-secret', 'live'); document.cookie = 'trial=live'; } catch (e) { /* shown by the checks */ }
var frame = document.getElementById('frame');
var results = document.getElementById('results');
var answered = false;

window.addEventListener('message', function (event) {
  var data = event.data;
  if (event.source !== frame.contentWindow || !data || data.source !== 'practice-trial') return;
  answered = true;
  var rows = Object.keys(data.seal).map(function (name) { return [name, data.seal[name]]; });
  rows.push(['Clients screen shows practice records', data.screen]);
  rows.push(['No errors', data.errors.length === 0]);
  results.textContent = '';
  var all = rows.every(function (row) { return row[1]; });
  var lines = [(all ? 'TRIAL PASSED' : 'TRIAL NOT PASSED') + (navigator.onLine ? ' (online)' : ' (offline)')];
  rows.forEach(function (row) { lines.push((row[1] ? 'OK   ' : 'FAIL ') + row[0]); });
  lines.concat(data.errors).forEach(function (text) {
    var p = document.createElement('p');
    p.textContent = text;
    results.appendChild(p);
  });
});

setTimeout(function () {
  if (!answered) results.textContent = 'TRIAL NOT PASSED: the sealed screen did not start.';
}, 10000);
frame.src = 'frame.html';
