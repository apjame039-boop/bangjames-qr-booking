# ระบบจองคิวอู่บังเจมส์ รีแมพ & เซอร์วิส (Render Ready)

โปรเจกต์นี้ถูกแปลงจากไฟล์ HTML เดี่ยวให้เชื่อมต่อกับ Node.js + Express Backend พร้อมใช้งานบน Render เพื่อให้ลูกค้าที่สแกน QR Code จากมือถือทุกคนสามารถจองคิวและซิงค์สถานะคิวกับหน้าจอแอดมินของร้านได้แบบเรียลไทม์

## วิธีอัปโหลดขึ้น Render (แนะนำ)
1. แตกไฟล์ `.zip` นี้ออกมา แล้วอัปโหลดไฟล์ทั้งหมดขึ้น GitHub Repository (สร้างเป็น Private หรือ Public ก็ได้)
2. เข้าเว็บ [Render Dashboard](https://dashboard.render.com/) กด **New +** -> **Web Service**
3. เชื่อมต่อกับ GitHub Repository ที่เพิ่งสร้าง
4. ตั้งค่าตามนี้ (หรือใช้ `render.yaml` ที่มีให้ในโฟลเดอร์):
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`
5. กด **Create Web Service** รอประมาณ 1-2 นาที จะได้ลิงก์ร้านเช่น `https://bangjames-qr-booking.onrender.com`
6. เปิดลิงก์ร้านที่ได้ แล้วแตะที่โลโก้ร้าน 5 ครั้งเพื่อเข้าสู่ระบบแอดมิน (`apjame039@gmail.com`) และพิมพ์ป้าย QR Code ได้เลย
