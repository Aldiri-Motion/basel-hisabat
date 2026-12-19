// إعدادات الربط مع قاعدة البيانات
window.STORE_CONFIG = {
  supabaseUrl: "https://znrzvqdoomnlskululxa.supabase.co",
  supabaseKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpucnp2cWRvb21ubHNrdWx1bHhhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MjI4MDAsImV4cCI6MjExMjI5ODgwMH0.IKXGSj-U5_F21GeZM3xX5w5uQG0CNyXyPyZ5Q752R1w"
};
// رابط التجربة: ?demo بيفتح نسخة تجريبية محلية (بيانات أمثلة على الجهاز، بدون حساب ولا سيرفر)
if (/[?&]demo\b/.test(location.search)) window.STORE_CONFIG = {};
