const { GarminConnect } = require('garmin-connect');

(async () => {
    // Initialize client with credentials (or use garmin.config.json)
    const gc = new GarminConnect({
        "username": "arshavsky.pasha@gmail.com",
        "password": "satraini100"
    });

    // Log in to Garmin Connect
    await gc.login();

    // Option A: Retrieve and save tokens for later reuse
    gc.saveTokenToFile('./tokens');

    // Option B: Restore from previously saved tokens instead of logging in
    // await gc.loadTokenByFile('./tokens');

    // Fetch user profile
    const profile = await gc.getUserProfile();
    console.log('User:', profile.userName);

    // Fetch a batch of activities
    const activities = await gc.getActivities(0, 5);
    console.log(`Fetched ${activities.length} activities:`);

    activities.forEach((act, i) => {
        console.log(`${i + 1}. ${act.activityName} (ID: ${act.activityId})`);
    });

    // Download details for the first activity
    if (activities.length > 0) {
        const details = await gc.getActivity({
            activityId: activities[0].activityId
        });
        console.log('Activity details:', details);
    }

    // Get today's step count
    const steps = await gc.getSteps(new Date());
    console.log('Steps today:', steps);

    // Get sleep data
    const sleepData = await gc.getSleepData(new Date('2023-08-25'));
    console.log('Sleep data:', sleepData);

    // Optional: fetch sleep duration
    const sleepDuration = await gc.getSleepDuration(new Date('2023-08-25'));
    console.log('Sleep duration:', sleepDuration);

    // Optional: retrieve heart rate
    const heartRate = await gc.getHeartRate(new Date('2023-08-25'));
    console.log('Heart rate on 2023-08-25:', heartRate);
})();
