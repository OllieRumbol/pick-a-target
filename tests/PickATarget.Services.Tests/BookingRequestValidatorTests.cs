using Microsoft.Extensions.Time.Testing;
using PickATarget.Services.Requests;
using PickATarget.Services.Validators;

namespace PickATarget.Services.Tests;

/// <summary>
/// Test 10 (plan section 7.2): the input checks in plan section 6, and the form of the details in spec section 6.2.
/// </summary>
[TestClass]
public sealed class BookingRequestValidatorTests
{
    private static readonly DateTimeOffset NoonInLondon = new(2026, 12, 22, 12, 0, 0, TimeSpan.Zero);

    private static readonly BookingRequest Valid = new(new DateOnly(2026, 12, 22), 17, "2a", "Robin", "Sample", "robin@example.com");

    [TestMethod]
    [DataRow("2026-12-22", 13)]
    [DataRow("2026-12-22", 22)]
    [DataRow("2026-12-23", 7)]
    [DataRow("2026-12-29", 22)]
    public void Validate_HourOnThePage_IsAllowed(string date, int hour)
    {
        Assert.IsNull(Validate(Valid with { Date = Date(date), Hour = hour }));
    }

    [TestMethod]
    [DataRow("2026-12-30", 17, DisplayName = "The 9th day")]
    [DataRow("2027-12-22", 17, DisplayName = "Next year")]
    [DataRow("9999-12-31", 17, DisplayName = "The last date there is")]
    [DataRow("2026-12-23", 6, DisplayName = "Before the first hour")]
    [DataRow("2026-12-23", 23, DisplayName = "After the last hour")]
    [DataRow("2026-12-23", 24, DisplayName = "Not an hour")]
    [DataRow("2026-12-23", -1, DisplayName = "Below zero")]
    public void Validate_HourNotOnThePage_IsRefused(string date, int hour)
    {
        var refusal = Validate(Valid with { Date = Date(date), Hour = hour });

        Assert.IsNotNull(refusal);
        Assert.IsFalse(refusal.HasStarted);
    }

    // Spec section 6.1 rule 3: an hour is past from the minute it starts.
    [TestMethod]
    [DataRow("2026-12-22T16:59:59Z", false)]
    [DataRow("2026-12-22T17:00:00Z", true)]
    [DataRow("2026-12-22T17:30:00Z", true)]
    [DataRow("2026-12-23T00:00:00Z", true, DisplayName = "The page stayed open past midnight")]
    public void Validate_StartTime_SaysWhetherTheHourHasStarted(string now, bool hasStarted)
    {
        var refusal = Validate(Valid, DateTimeOffset.Parse(now, System.Globalization.CultureInfo.InvariantCulture));

        Assert.AreEqual(hasStarted, refusal?.HasStarted ?? false);
        Assert.AreEqual(hasStarted, refusal is not null);
    }

    // In summer London is one hour ahead of Azure's clock. 16:00 UTC is 17:00 in London.
    [TestMethod]
    public void Validate_InSummer_UsesLondonTime()
    {
        var request = Valid with { Date = new DateOnly(2027, 7, 1) };

        Assert.IsNull(Validate(request, new DateTimeOffset(2027, 7, 1, 15, 59, 0, TimeSpan.Zero)));
        Assert.IsTrue(Validate(request, new DateTimeOffset(2027, 7, 1, 16, 0, 0, TimeSpan.Zero))?.HasStarted);

        // 23:00 UTC on 23 June is already 24 June in London, so 1 July is the 8th day.
        Assert.IsNull(Validate(request, new DateTimeOffset(2027, 6, 23, 23, 0, 0, TimeSpan.Zero)));
        Assert.IsNotNull(Validate(request, new DateTimeOffset(2027, 6, 23, 22, 59, 0, TimeSpan.Zero)));
    }

    [TestMethod]
    [DataRow("1a")]
    [DataRow("4b")]
    public void Validate_HalfTarget_IsAllowed(string target)
    {
        Assert.IsNull(Validate(Valid with { Target = target }));
    }

    [TestMethod]
    [DataRow("")]
    [DataRow("2A")]
    [DataRow("2")]
    [DataRow("5a")]
    [DataRow("4b085024-7204-4293-9bf8-c4c65e1044b7", DisplayName = "Picktime's id for 2a")]
    public void Validate_NotAHalfTarget_IsRefused(string target)
    {
        Assert.IsNotNull(Validate(Valid with { Target = target }));
    }

    [TestMethod]
    [DataRow("")]
    [DataRow("   ")]
    [DataRow("123456789012345678901234567890123456789012345678901", DisplayName = "51 characters")]
    public void Validate_NameMissingOrTooLong_IsRefused(string name)
    {
        Assert.IsNotNull(Validate(Valid with { FirstName = name }), "First name");
        Assert.IsNotNull(Validate(Valid with { LastName = name }), "Last name");
    }

    [TestMethod]
    public void Validate_LongestDetails_AreAllowed()
    {
        var name = new string('n', 50);
        var email = new string('e', 242) + "@example.com";
        Assert.AreEqual(254, email.Length);

        Assert.IsNull(Validate(Valid with { FirstName = name, LastName = name, Email = email }));
        Assert.IsNotNull(Validate(Valid with { Email = "e" + email }), "255 characters");
    }

    [TestMethod]
    [DataRow("")]
    [DataRow("robin")]
    [DataRow("robin@example")]
    [DataRow("@example.com")]
    [DataRow("robin@.com")]
    [DataRow("robin@example.")]
    [DataRow("robin@@example.com")]
    [DataRow("robin @example.com")]
    [DataRow(" robin@example.com")]
    [DataRow("robin@example.com\n", DisplayName = "A line break at the end")]
    public void Validate_NotAnEmail_IsRefused(string email)
    {
        Assert.IsNotNull(Validate(Valid with { Email = email }));
    }

    private static BookingRefusal? Validate(BookingRequest request, DateTimeOffset? now = null)
    {
        var clock = new LondonClock(new FakeTimeProvider(now ?? NoonInLondon));

        return new BookingRequestValidator(clock).Validate(request);
    }

    private static DateOnly Date(string date)
    {
        return DateOnly.Parse(date, System.Globalization.CultureInfo.InvariantCulture);
    }
}
