/* ==========================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   ทำงานตาม element ที่เจอในหน้านั้นๆ
   - product.html : #filter-bar, #product-list
   - order.html   : #orderForm, #customerName, #contact, #items, #total, #note
   - admin.html   : #ordersTable tbody
   ========================================================== */

(function () {
  'use strict';

  /* ---------- Config ---------- */
  var ORDER_ENDPOINT =
    'https://script.google.com/macros/s/AKfycbx7rr4Zgq0LgpasohAf6A5liPbNzvC6GaEdJ-17rMzpqN8cr0umeH3Os53K7_E3ftkD/exec';

  var ORDERS_CSV_URL =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vRRzELblecCGWXXkgo-8XpV-EW7Fi78c--FJHUtCaYDtLkGlyYXNvHxp67CVgu0OjGbaqAUZhgdFunn/pub?gid=0&single=true&output=csv';

  var MOODS = [
    { key: 'all', label: 'ทั้งหมด' },
    { key: 'fresh', label: 'Fresh' },
    { key: 'sweet', label: 'Sweet' },
    { key: 'confident', label: 'Confident' },
    { key: 'romance', label: 'Romance' }
  ];

  var MOOD_LABEL = {
    fresh: 'Fresh',
    sweet: 'Sweet',
    confident: 'Confident',
    romance: 'Romance'
  };

  /* ---------- Helpers ---------- */
  function formatPrice(n) {
    return Number(n).toLocaleString('th-TH');
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* ชื่อที่ใช้ส่งไปหน้าสั่งซื้อ เช่น "น้ำหอมฉีดตัว Fresh เล็ก 30ml" */
  function orderItemName(p) {
    return p.size ? p.name + ' ' + p.size : p.name;
  }

  /* ==========================================================
     1) product.html — รายการสินค้า + ตัวกรอง mood
     ========================================================== */
  function initProducts() {
    var filterBar = document.getElementById('filter-bar');
    var list = document.getElementById('product-list');
    if (!filterBar || !list) return;

    var products = [];
    var currentMood = 'all';

    function getMoodFromUrl() {
      var m = (new URLSearchParams(window.location.search).get('mood') || '').toLowerCase();
      return MOODS.some(function (x) { return x.key === m; }) ? m : 'all';
    }

    function renderFilter() {
      filterBar.innerHTML = '';
      MOODS.forEach(function (m) {
        var btn = el('button', 'filter__btn', m.label);
        btn.type = 'button';
        btn.dataset.mood = m.key;
        btn.setAttribute('aria-pressed', String(m.key === currentMood));
        if (m.key === currentMood) btn.classList.add('is-active');
        btn.addEventListener('click', function () { setMood(m.key); });
        filterBar.appendChild(btn);
      });
    }

    function setMood(mood) {
      currentMood = mood;

      /* อัปเดต URL ให้แชร์ลิงก์ที่กรองแล้วได้ */
      var url = new URL(window.location.href);
      if (mood === 'all') url.searchParams.delete('mood');
      else url.searchParams.set('mood', mood);
      window.history.replaceState(null, '', url);

      renderFilter();
      renderProducts();
    }

    function createCard(p) {
      var card = el('article', 'card');
      card.dataset.mood = p.mood;

      /* รูป */
      var media = el('div', 'card__media');
      var img = document.createElement('img');
      img.src = p.image;
      img.alt = p.name;
      img.loading = 'lazy';
      media.appendChild(img);

      /* เนื้อหา */
      var body = el('div', 'card__body');

      var moodRow = el('div', 'card__mood');
      moodRow.appendChild(el('span', 'mood-dot'));
      moodRow.appendChild(el('span', null, MOOD_LABEL[p.mood] || p.mood));

      var title = el('h3', 'card__title', p.name);
      var meta = el('p', 'card__meta', p.size ? 'ขนาด ' + p.size : 'โรลออน');

      body.appendChild(moodRow);
      body.appendChild(title);
      body.appendChild(meta);

      /* ราคา + ปุ่มสั่งซื้อ */
      var foot = el('div', 'card__foot');
      var price = el('span', 'price', formatPrice(p.price));
      price.appendChild(el('small', null, 'บาท'));

      var order = el('a', 'btn btn--sm', 'สั่งซื้อ');
      order.href =
        'order.html?item=' + encodeURIComponent(orderItemName(p)) +
        '&price=' + encodeURIComponent(p.price);

      foot.appendChild(price);
      foot.appendChild(order);

      card.appendChild(media);
      card.appendChild(body);
      card.appendChild(foot);
      return card;
    }

    function renderProducts() {
      list.innerHTML = '';
      var shown = products.filter(function (p) {
        return currentMood === 'all' || p.mood === currentMood;
      });

      if (!shown.length) {
        list.appendChild(el('p', 'text-center', 'ไม่พบสินค้าในหมวดนี้'));
        return;
      }
      shown.forEach(function (p) { list.appendChild(createCard(p)); });
    }

    currentMood = getMoodFromUrl();
    renderFilter();
    list.appendChild(el('p', 'text-center', 'กำลังโหลดสินค้า...'));

    fetch('products.json')
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        products = data;
        renderProducts();
      })
      .catch(function (err) {
        console.error(err);
        list.innerHTML = '';
        list.appendChild(el('p', 'text-center', 'โหลดสินค้าไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง'));
      });
  }

  /* ==========================================================
     2) order.html — เติมฟอร์มอัตโนมัติ + ส่งคำสั่งซื้อ
     ========================================================== */
  function initOrder() {
    var form = document.getElementById('orderForm');
    if (!form) return;

    var params = new URLSearchParams(window.location.search);
    var itemField = document.getElementById('items');
    var totalField = document.getElementById('total');

    /* เติมทั้งชื่อสินค้า (#items) และราคา (#total) */
    var item = params.get('item');
    var price = params.get('price');
    if (itemField && item) itemField.value = item;
    if (totalField && price) totalField.value = price;

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var payload = {
        customerName: document.getElementById('customerName').value.trim(),
        contact: document.getElementById('contact').value.trim(),
        items: document.getElementById('items').value.trim(),
        total: document.getElementById('total').value.trim(),
        note: document.getElementById('note').value.trim()
      };

      var submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;

      fetch(ORDER_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify(payload)
      })
        .then(function () { window.location.href = 'thankyou.html'; })
        .catch(function (error) {
          console.error(error);
          alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
          if (submitBtn) submitBtn.disabled = false;
        });
    });
  }

  /* ==========================================================
     3) admin.html — ตารางออเดอร์จาก Google Sheets (CSV)
     ========================================================== */

  /* parse CSV เอง: รองรับ "ข้อความมี, คอมมา", "" (quote ซ้อน) และขึ้นบรรทัดใหม่ในช่อง */
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;

    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); /* ตัด BOM */

    for (var i = 0; i < text.length; i++) {
      var c = text[i];

      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else {
          field += c;
        }
      } else if (c === '"') {
        inQuotes = true;
      } else if (c === ',') {
        row.push(field); field = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        rows.push(row); row = [];
      } else {
        field += c;
      }
    }

    /* แถวสุดท้ายที่ไม่มี newline ปิดท้าย */
    if (field !== '' || row.length) { row.push(field); rows.push(row); }

    /* ตัดแถวว่าง */
    return rows.filter(function (r) {
      return r.some(function (cell) { return cell.trim() !== ''; });
    });
  }

  function initAdmin() {
    var tbody = document.querySelector('#ordersTable tbody');
    if (!tbody) return;

    function message(text) {
      tbody.innerHTML = '';
      var tr = document.createElement('tr');
      var td = el('td', 'text-center', text);
      td.colSpan = 6;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }

    message('กำลังโหลดข้อมูล...');

    fetch(ORDERS_CSV_URL)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        var rows = parseCSV(text);
        rows.shift(); /* ตัดแถวหัวตาราง */

        if (!rows.length) { message('ยังไม่มีคำสั่งซื้อ'); return; }

        /* ชีตเพิ่มแถวใหม่ต่อท้ายเสมอ จึงกลับลำดับให้ล่าสุดขึ้นก่อน */
        rows.reverse();

        tbody.innerHTML = '';
        rows.forEach(function (r) {
          var tr = document.createElement('tr');
          /* คอลัมน์: วันเวลา, ชื่อลูกค้า, เบอร์โทร/Line, รายการสินค้า, จำนวนเงินรวม, หมายเหตุ */
          for (var i = 0; i < 6; i++) {
            var val = (r[i] || '').trim();
            if (i === 4 && val !== '' && !isNaN(Number(val))) val = formatPrice(val);
            tr.appendChild(el('td', null, val)); /* textContent กัน XSS */
          }
          tbody.appendChild(tr);
        });
      })
      .catch(function (err) {
        console.error(err);
        message('โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง');
      });
  }

  /* ---------- Init ---------- */
  function init() {
    initProducts();
    initOrder();
    initAdmin();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
