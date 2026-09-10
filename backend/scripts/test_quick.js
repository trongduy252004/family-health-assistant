const test = async () => {
  try {
    const res = await fetch('http://127.0.0.1:5000/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Nguyễn Văn B',
        email: `test_${Date.now()}@gmail.com`,
        password: 'password123',
      }),
    });
    const data = await res.json();
    console.log('REGISTER RESPONSE:', res.status, data);

    if (data.token) {
      const loginRes = await fetch('http://127.0.0.1:5000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account: data.user.email,
          password: 'password123',
        }),
      });
      const loginData = await loginRes.json();
      console.log('LOGIN RESPONSE:', loginRes.status, loginData);

      const famRes = await fetch('http://127.0.0.1:5000/api/family/my-families', {
        headers: { Authorization: `Bearer ${loginData.token}` },
      });
      const famData = await famRes.json();
      console.log('FAMILIES RESPONSE:', famRes.status, famData);
    }
  } catch (err) {
    console.error('FETCH ERROR:', err);
  }
};

test();
