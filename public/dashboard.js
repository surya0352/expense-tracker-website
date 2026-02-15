async function loadUser() {
    try {
        const response = await fetch('/get-user');
        const data = await response.json();
        document.getElementById('username').innerText = data.name;
    } catch (error) {
        console.log(error);
    }
}

loadUser();
